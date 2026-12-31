import { createAdminClient } from "@/lib/supabase/admin";
import { scanDocumentOcr } from "./service";
import { kickDocumentPreviews } from "./preview-ensure";
import { shouldEnqueueOcrForUpload } from "./ocr-upload-trigger";
import { documentOcrEnabled } from "./document-pipeline-flags";
import { closeStaleProcessingOcrJobs } from "./ocr/ocr-job-recovery";
import type { DocumentEntityType } from "./types";

type ReviewJob = {
  id: string;
  driver_id: string;
  document_id: string;
  entity_type: "driver_document" | "vehicle_document";
  document_type: string;
  file_url: string | null;
  attempts: number;
};

type WorkerGlobal = typeof globalThis & {
  __vlDocumentOcrWorker?: { running: boolean; timer: ReturnType<typeof setInterval> | null };
};

function workerState() {
  const globalState = globalThis as WorkerGlobal;
  if (!globalState.__vlDocumentOcrWorker) {
    globalState.__vlDocumentOcrWorker = { running: false, timer: null };
  }
  return globalState.__vlDocumentOcrWorker;
}

async function finishJob(
  supabase: any,
  jobId: string,
  status: "manual" | "skipped" | "failed" | "queued",
  reason: string
) {
  const { error } = await supabase
    .from("document_auto_review_jobs")
    .update({
      status,
      reason,
      updated_at: new Date().toISOString(),
      finished_at: status === "queued" ? null : new Date().toISOString(),
    })
    .eq("id", jobId);
  if (error) throw new Error(error.message);
}

async function claimNextQueuedJob(supabase: any): Promise<ReviewJob | null> {
  const staleBefore = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  await supabase
    .from("document_auto_review_jobs")
    .update({ status: "queued", updated_at: new Date().toISOString() })
    .eq("status", "processing")
    .lt("updated_at", staleBefore);

  const { data, error } = await supabase
    .from("document_auto_review_jobs")
    .select("id, driver_id, document_id, entity_type, document_type, file_url, attempts")
    .eq("status", "queued")
    .order("updated_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;

  const { data: claimed, error: claimError } = await supabase
    .from("document_auto_review_jobs")
    .update({
      status: "processing",
      attempts: (data.attempts || 0) + 1,
      updated_at: new Date().toISOString(),
    })
    .eq("id", data.id)
    .eq("status", "queued")
    .select("id, driver_id, document_id, entity_type, document_type, file_url, attempts")
    .maybeSingle();
  if (claimError) throw new Error(claimError.message);
  return (claimed as ReviewJob | null) ?? null;
}

async function loadDocument(supabase: any, entityType: string, documentId: string) {
  const table = entityType === "driver_document" ? "driver_documents" : "vehicle_documents";
  const { data, error } = await supabase
    .from(table)
    .select("id, status, file_url, mime_type, document_type")
    .eq("id", documentId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as {
    id: string;
    status: string | null;
    file_url: string | null;
    mime_type: string | null;
    document_type: string;
  } | null;
}

export async function processDocumentOcrQueue(limit = 1) {
  if (!documentOcrEnabled()) return { processed: 0, completed: 0, skipped: 0, failed: 0 };
  const supabase = createAdminClient();
  if (!supabase) return { processed: 0, completed: 0, skipped: 0, failed: 0 };

  await closeStaleProcessingOcrJobs(supabase).catch((error) => {
    console.error("[document-ocr-worker]", error instanceof Error ? error.message : error);
  });

  let processed = 0;
  let completed = 0;
  let skipped = 0;
  let failed = 0;

  for (let index = 0; index < limit; index += 1) {
    const job = await claimNextQueuedJob(supabase);
    if (!job) break;
    processed += 1;
    try {
      const document = await loadDocument(supabase, job.entity_type, job.document_id);
      if (!document?.file_url || (job.file_url && document.file_url !== job.file_url)) {
        skipped += 1;
        await finishJob(supabase, job.id, "skipped", "The file changed before OCR started.");
        continue;
      }
      kickDocumentPreviews(document.file_url, document.mime_type);
      if (
        !shouldEnqueueOcrForUpload({
          fileUrl: document.file_url,
          documentType: job.document_type,
        })
      ) {
        skipped += 1;
        await finishJob(supabase, job.id, "skipped", "This document type is not eligible for OCR.");
        continue;
      }
      const heartbeat = setInterval(() => {
        void supabase
          .from("document_auto_review_jobs")
          .update({ updated_at: new Date().toISOString() })
          .eq("id", job.id)
          .eq("status", "processing");
      }, 30000);
      try {
        await scanDocumentOcr(supabase, {
          driverId: job.driver_id,
          actorId: null,
          entityType: job.entity_type as DocumentEntityType,
          documentId: job.document_id,
          documentType: job.document_type,
        });
      } finally {
        clearInterval(heartbeat);
      }
      completed += 1;
      await finishJob(
        supabase,
        job.id,
        "manual",
        "OCR completed. Automatic approval is off. Administrator review is required."
      );
    } catch (error) {
      failed += 1;
      const message = error instanceof Error ? error.message : "OCR failed";
      if ((job.attempts || 0) + 1 < 3) {
        await finishJob(supabase, job.id, "queued", message);
      } else {
        await finishJob(supabase, job.id, "failed", message);
      }
    }
  }

  return { processed, completed, skipped, failed };
}

export function kickDocumentOcrWorker() {
  if (!documentOcrEnabled()) return;
  const state = workerState();
  if (state.running) return;
  state.running = true;
  void processDocumentOcrQueue(1)
    .catch((error) => {
      console.error("[document-ocr-worker]", error instanceof Error ? error.message : error);
    })
    .finally(() => {
      state.running = false;
    });
}

export function startDocumentOcrPoller() {
  if (!documentOcrEnabled()) return;
  const state = workerState();
  if (state.timer) return;
  state.timer = setInterval(() => {
    kickDocumentOcrWorker();
  }, 15000);
  kickDocumentOcrWorker();
}
