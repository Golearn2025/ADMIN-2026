export const OCR_JOB_TIMEOUT_MS = 4 * 60 * 1000;
export const OCR_STALE_AFTER_MS = 15 * 60 * 1000;
export const OCR_HEARTBEAT_MS = 30 * 1000;
export const OCR_MAX_ATTEMPTS = 3;

export function ocrRetryBackoffMs(attempt: number | null | undefined) {
  const safeAttempt = Math.max(1, Number(attempt) || 1);
  return Math.min(15 * 60 * 1000, 30 * 1000 * 2 ** (safeAttempt - 1));
}

export function isStaleOcrJob(updatedAt: string | null | undefined, now = Date.now()) {
  if (!updatedAt) return true;
  const stamp = Date.parse(updatedAt);
  if (!Number.isFinite(stamp)) return true;
  return now - stamp >= OCR_STALE_AFTER_MS;
}

export function nextOcrAttempt(attempt: number | null | undefined) {
  return Math.max(1, Number(attempt) || 1) + 1;
}

export function canRetryOcrJob(attempt: number | null | undefined) {
  return Math.max(1, Number(attempt) || 1) < OCR_MAX_ATTEMPTS;
}

export async function withOcrTimeout<T>(work: Promise<T>, timeoutMs = OCR_JOB_TIMEOUT_MS): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error("OCR timed out"));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Marks stale processing jobs as failed so they can be retried later.
 * Does not rescan documents and must not be run against production without approval.
 */
export function productionOcrRecoveryBlocked(supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL) {
  if (process.env.OCR_ALLOW_PRODUCTION_RECOVERY === "1") return false;
  return Boolean(supabaseUrl && /supabase\.co/i.test(supabaseUrl));
}

export async function recoverStaleOcrJobs(
  supabase: {
    from: (table: string) => any;
  },
  now = new Date()
) {
  if (productionOcrRecoveryBlocked()) {
    throw new Error("Stale OCR recovery is blocked against production");
  }
  const staleBefore = new Date(now.getTime() - OCR_STALE_AFTER_MS).toISOString();
  const { data, error } = await supabase
    .from("document_ocr_jobs")
    .select("id, attempt, updated_at, status")
    .eq("status", "processing")
    .lt("updated_at", staleBefore);
  if (error) throw new Error(error.message);

  const recovered: string[] = [];
  for (const job of data || []) {
    const { error: updateError } = await supabase
      .from("document_ocr_jobs")
      .update({
        status: "failed",
        error_message: "OCR job timed out while processing",
        updated_at: now.toISOString(),
      })
      .eq("id", job.id)
      .eq("status", "processing");
    if (updateError) throw new Error(updateError.message);
    recovered.push(job.id);
  }
  return recovered;
}

/**
 * Closes stale processing jobs. If OCR already exists, the job is completed
 * without a rescan. Otherwise it is marked failed and left for a later retry.
 */
export async function closeStaleOcrJobsWithoutRescan(
  supabase: {
    from: (table: string) => any;
  },
  now = new Date()
) {
  if (productionOcrRecoveryBlocked()) {
    throw new Error("Stale OCR recovery is blocked against production");
  }
  const staleBefore = new Date(now.getTime() - OCR_STALE_AFTER_MS).toISOString();
  const { data, error } = await supabase
    .from("document_ocr_jobs")
    .select("id, document_id, attempt, updated_at, status")
    .eq("status", "processing")
    .lt("updated_at", staleBefore);
  if (error) throw new Error(error.message);

  const closed: Array<{ id: string; documentId: string; status: "completed" | "failed" }> = [];
  for (const job of data || []) {
    const { data: ocr, error: ocrError } = await supabase
      .from("document_field_sets")
      .select("id")
      .eq("document_id", job.document_id)
      .eq("layer", "ocr_extracted")
      .maybeSingle();
    if (ocrError) throw new Error(ocrError.message);
    const hasOcr = Boolean(ocr?.id);
    const { error: updateError } = await supabase
      .from("document_ocr_jobs")
      .update({
        status: hasOcr ? "completed" : "failed",
        error_message: hasOcr
          ? "Closed stale duplicate processing job; OCR extraction already stored"
          : "OCR job timed out while processing",
        updated_at: now.toISOString(),
      })
      .eq("id", job.id)
      .eq("status", "processing");
    if (updateError) throw new Error(updateError.message);
    closed.push({
      id: job.id,
      documentId: job.document_id,
      status: hasOcr ? "completed" : "failed",
    });
  }
  return closed;
}

/**
 * Closes processing jobs whose lease expired. Does not rescan and does not
 * retry historical failed jobs. A job with a recent heartbeat is left alone.
 */
export async function closeStaleProcessingOcrJobs(
  supabase: {
    from: (table: string) => any;
  },
  now = new Date()
) {
  const staleBefore = new Date(now.getTime() - OCR_STALE_AFTER_MS).toISOString();
  const { data, error } = await supabase
    .from("document_ocr_jobs")
    .select("id, document_id, attempt, updated_at, status")
    .eq("status", "processing")
    .lt("updated_at", staleBefore);
  if (error) throw new Error(error.message);

  const closed: Array<{ id: string; documentId: string; status: "completed" | "failed" }> = [];
  for (const job of data || []) {
    const { data: ocr, error: ocrError } = await supabase
      .from("document_field_sets")
      .select("id")
      .eq("document_id", job.document_id)
      .eq("layer", "ocr_extracted")
      .maybeSingle();
    if (ocrError) throw new Error(ocrError.message);
    const hasOcr = Boolean(ocr?.id);
    const permanent = !canRetryOcrJob(job.attempt);
    const { error: updateError } = await supabase
      .from("document_ocr_jobs")
      .update({
        status: hasOcr ? "completed" : "failed",
        error_message: hasOcr
          ? "Closed stale duplicate processing job; OCR extraction already stored"
          : permanent
            ? "OCR job reached the retry limit after a stale processing lease"
            : "OCR job timed out while processing",
        updated_at: now.toISOString(),
      })
      .eq("id", job.id)
      .eq("status", "processing")
      .lt("updated_at", staleBefore);
    if (updateError) throw new Error(updateError.message);
    closed.push({
      id: job.id,
      documentId: job.document_id,
      status: hasOcr ? "completed" : "failed",
    });
  }
  return closed;
}

export async function heartbeatOcrJob(
  supabase: { from: (table: string) => any },
  jobId: string
) {
  const { error } = await supabase
    .from("document_ocr_jobs")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", jobId)
    .eq("status", "processing");
  if (error) throw new Error(error.message);
}
