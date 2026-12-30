import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createAdminClient } from "../lib/supabase/admin";
import { closeStaleOcrJobsWithoutRescan } from "../lib/document-intelligence/ocr/ocr-job-recovery";

function loadEnv() {
  const text = readFileSync(resolve(process.cwd(), ".env.local"), "utf8");
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const index = trimmed.indexOf("=");
    const key = trimmed.slice(0, index);
    const value = trimmed.slice(index + 1).trim().replace(/^['"]|['"]$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

async function countStatus(supabase: ReturnType<typeof createAdminClient>, status: string) {
  if (!supabase) return 0;
  const { count, error } = await supabase
    .from("document_ocr_jobs")
    .select("id", { count: "exact", head: true })
    .eq("status", status);
  if (error) throw new Error(error.message);
  return count || 0;
}

async function main() {
  loadEnv();
  process.env.OCR_ALLOW_PRODUCTION_RECOVERY = "1";
  const execute = process.argv.includes("--execute");
  const supabase = createAdminClient();
  if (!supabase) throw new Error("Supabase is not configured");

  const before = {
    processing: await countStatus(supabase, "processing"),
    completed: await countStatus(supabase, "completed"),
    failed: await countStatus(supabase, "failed"),
    skipped: await countStatus(supabase, "skipped"),
  };

  const { data: processing, error } = await supabase
    .from("document_ocr_jobs")
    .select("id, document_id, document_type, updated_at")
    .eq("status", "processing");
  if (error) throw new Error(error.message);

  const documentIds = [...new Set((processing || []).map((row) => String(row.document_id)))];
  let withOcr = 0;
  for (const documentId of documentIds) {
    const { data } = await supabase
      .from("document_field_sets")
      .select("id")
      .eq("document_id", documentId)
      .eq("layer", "ocr_extracted")
      .maybeSingle();
    if (data?.id) withOcr += 1;
  }

  let closed: Array<{ status: string }> = [];
  if (execute) {
    closed = await closeStaleOcrJobsWithoutRescan(supabase);
  }

  const after = {
    processing: await countStatus(supabase, "processing"),
    completed: await countStatus(supabase, "completed"),
    failed: await countStatus(supabase, "failed"),
    skipped: await countStatus(supabase, "skipped"),
  };

  const { data: autoJobs, error: autoError } = await supabase.from("document_auto_review_jobs").select("status");
  if (autoError) throw new Error(autoError.message);
  const autoCounts: Record<string, number> = {};
  for (const row of autoJobs || []) autoCounts[row.status] = (autoCounts[row.status] || 0) + 1;

  const { data: recentDocs } = await supabase
    .from("driver_documents")
    .select("id, document_type, status, upload_date, created_at")
    .gte("created_at", "2026-12-28T00:00:00Z")
    .limit(20);

  console.log(
    JSON.stringify(
      {
        execute,
        before,
        processingJobs: (processing || []).length,
        processingDocuments: documentIds.length,
        processingDocumentsWithOcr: withOcr,
        closed: closed.length,
        closedCompleted: closed.filter((row) => row.status === "completed").length,
        closedFailed: closed.filter((row) => row.status === "failed").length,
        after,
        autoReviewJobs: autoCounts,
        recentDriverUploadsSince28: (recentDocs || []).length,
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
