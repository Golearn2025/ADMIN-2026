import { requireDocumentStaff } from "@/lib/auth/document-staff";
import { documentAutoApprovalEnabled } from "@/lib/document-intelligence/document-pipeline-flags";
import { isStaleOcrJob } from "@/lib/document-intelligence/ocr/ocr-job-recovery";
import { scanDocumentOcr } from "@/lib/document-intelligence/service";
import type { DocumentEntityType } from "@/lib/document-intelligence/types";
import { createAdminClient } from "@/lib/supabase/admin";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 180;

const HISTORICAL_STUCK_JOBS = new Set([
  "7d85c6f9-d46d-4c86-a61b-4c4eecf383f6",
  "e021f643-2988-4e21-84ba-87c47c5f177b",
]);

export async function POST(request: NextRequest) {
  const staff = await requireDocumentStaff();
  if (!staff.ok) return staff.response;
  if (documentAutoApprovalEnabled()) {
    return NextResponse.json({ error: "OCR retry is blocked while automatic approval is enabled" }, { status: 409 });
  }

  const body = await request.json().catch(() => ({}));
  const jobId = String(body.jobId || "");
  if (!jobId) return NextResponse.json({ error: "jobId is required" }, { status: 400 });

  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "OCR retry is unavailable" }, { status: 500 });

  const { data: job, error } = await admin
    .from("document_ocr_jobs")
    .select("id, driver_id, document_id, entity_type, document_type, status, attempt, updated_at")
    .eq("id", jobId)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!job) return NextResponse.json({ error: "OCR job not found" }, { status: 404 });

  const staleProcessing = job.status === "processing" && isStaleOcrJob(job.updated_at);
  const failed = job.status === "failed";
  if (!staleProcessing && !failed) {
    return NextResponse.json({ error: "Only a stale or failed OCR job can be retried" }, { status: 409 });
  }
  if (job.status === "processing" && !staleProcessing) {
    return NextResponse.json({ error: "An active OCR lease is still running" }, { status: 409 });
  }

  const table = job.entity_type === "driver_document" ? "driver_documents" : "vehicle_documents";
  const { data: document } = await admin.from(table).select("id, file_url, status").eq("id", job.document_id).maybeSingle();
  if (!document?.file_url) {
    return NextResponse.json({ error: "The current document file is missing" }, { status: 409 });
  }

  try {
    await scanDocumentOcr(admin, {
      driverId: job.driver_id,
      actorId: staff.staff.userId,
      entityType: job.entity_type as DocumentEntityType,
      documentId: job.document_id,
      documentType: job.document_type,
    });
  } catch (scanError) {
    return NextResponse.json(
      { error: scanError instanceof Error ? scanError.message : "OCR retry failed" },
      { status: 500 }
    );
  }

  const { data: latest } = await admin
    .from("document_ocr_jobs")
    .select("id, status, attempt, error_message, updated_at")
    .eq("document_id", job.document_id)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return NextResponse.json({
    retried: true,
    historicalStuckJob: HISTORICAL_STUCK_JOBS.has(jobId),
    autoApproval: false,
    previousJobId: jobId,
    latestJob: latest || null,
  });
}
