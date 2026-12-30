import { createAdminClient } from "@/lib/supabase/admin";
import {
  decideDocumentAutoReview,
  isAutoReviewDocumentType,
  type AutoReviewDecision,
} from "./auto-review";
import { bestRecordField } from "@/lib/compliance/mot-due";
import {
  getDriverCompliancePayload,
  scanDocumentOcr,
} from "./service";
import { kickDocumentPreviews } from "./preview-ensure";
import type { DocumentEntityType, StructuredFields } from "./types";
import { isStructuredDocumentType } from "./field-catalog";
import { shouldEnqueueOcrForUpload } from "./ocr-upload-trigger";

type ReviewJob = {
  id: string;
  driver_id: string;
  document_id: string;
  entity_type: "driver_document" | "vehicle_document";
  document_type: string;
  file_url: string | null;
  attempts: number;
};

type RunnerGlobal = typeof globalThis & {
  __vlDocumentAutoReview?: { running: boolean; timer: ReturnType<typeof setInterval> | null };
};

function runnerState() {
  const globalState = globalThis as RunnerGlobal;
  if (!globalState.__vlDocumentAutoReview) {
    globalState.__vlDocumentAutoReview = { running: false, timer: null };
  }
  return globalState.__vlDocumentAutoReview;
}

function extractedFields(record: { fields: Array<{ key: string; extracted: string | null }> }): StructuredFields {
  return Object.fromEntries(record.fields.map((field) => [field.key, field.extracted]));
}

async function loadDocument(supabase: any, entityType: string, documentId: string) {
  const table = entityType === "driver_document" ? "driver_documents" : "vehicle_documents";
  const { data, error } = await supabase
    .from(table)
    .select("id, status, file_url, expiry_date, licence_number, issuing_authority, document_type")
    .eq("id", documentId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as {
    id: string;
    status: string | null;
    file_url: string | null;
    expiry_date: string | null;
    licence_number: string | null;
    issuing_authority: string | null;
    document_type: string;
  } | null;
}

async function finishJob(
  supabase: any,
  jobId: string,
  status: "approved" | "manual" | "skipped" | "failed" | "queued",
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

export async function reviewScannedDocument(
  supabase: any,
  input: {
    driverId: string;
    actorId: string | null;
    entityType: DocumentEntityType;
    documentId: string;
    documentType: string;
  }
): Promise<AutoReviewDecision> {
  const document = await loadDocument(supabase, input.entityType, input.documentId);
  if (!document) {
    return { action: "skip", reason: "Document not found.", expiryDate: null };
  }

  if (
    shouldEnqueueOcrForUpload({
      fileUrl: document.file_url,
      documentType: input.documentType,
    })
  ) {
    await scanDocumentOcr(supabase, {
      driverId: input.driverId,
      actorId: input.actorId,
      entityType: input.entityType,
      documentId: input.documentId,
      documentType: input.documentType,
    });
  }

  if (!isAutoReviewDocumentType(input.documentType)) {
    return {
      action: "skip",
      reason: "This document type stays on manual review.",
      expiryDate: null,
    };
  }

  let payload = await getDriverCompliancePayload(supabase, input.driverId);
  let record = payload.documents.find((item) => item.documentId === input.documentId);
  if (!record) {
    return { action: "manual", reason: "The scanned document could not be loaded.", expiryDate: null };
  }

  payload = await getDriverCompliancePayload(supabase, input.driverId);
  record = payload.documents.find((item) => item.documentId === input.documentId);
  if (!record) {
    return { action: "manual", reason: "The scanned document could not be loaded.", expiryDate: null };
  }

  const vehicle = payload.documents.find(
    (item) => item.documentType === "phv_licence" && item.vehicleId === record?.vehicleId
  );
  const pco = payload.documents.find((item) => item.documentType === "pco_licence");
  const v5c = payload.documents.find(
    (item) => item.documentType === "v5c_logbook" && item.vehicleId === record?.vehicleId
  );
  const vehiclesPlate =
    record.fields.find((field) => field.key === "vehicle_registration")?.declared ||
    vehicle?.fields.find((field) => field.key === "vehicle_registration")?.declared ||
    null;

  const { data: vehicleRow } = record.vehicleId
    ? await supabase.from("vehicles").select("license_plate").eq("id", record.vehicleId).maybeSingle()
    : { data: null };

  const decision = decideDocumentAutoReview({
    documentType: input.documentType,
    status: document.status,
    confidence: record.ocrConfidence,
    extracted: extractedFields(record),
    knownLicenceNumber:
      record.fields.find((field) => field.key === "licence_number")?.confirmed ||
      document.licence_number,
    knownSurname: record.fields.find((field) => field.key === "surname")?.confirmed || null,
    knownDateOfBirth: record.fields.find((field) => field.key === "date_of_birth")?.confirmed || null,
    vehiclePlate: vehicleRow?.license_plate || vehiclesPlate,
    classificationMismatch: record.classificationMismatch === true,
    driverAuthority: bestRecordField(pco, "issuing_authority"),
    vehicleAuthority: bestRecordField(vehicle, "issuing_authority"),
    firstRegistrationDate: bestRecordField(v5c, "first_registration_date"),
  });

  if (decision.action === "approve") {
    return {
      action: "manual",
      reason: "OCR remains a proposal. Automatic approval is disabled until an administrator verifies the fields.",
      expiryDate: decision.expiryDate,
    };
  }

  return decision;
}

async function claimNextJob(supabase: any): Promise<ReviewJob | null> {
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

export async function processDocumentAutoReviewQueue(limit = 1) {
  const supabase = createAdminClient();
  if (!supabase) return { processed: 0, approved: 0, manual: 0, failed: 0 };

  let processed = 0;
  let approved = 0;
  let manual = 0;
  let failed = 0;

  for (let index = 0; index < limit; index += 1) {
    const job = await claimNextJob(supabase);
    if (!job) break;
    processed += 1;

    try {
      const document = await loadDocument(supabase, job.entity_type, job.document_id);
      if (!document?.file_url || (job.file_url && document.file_url !== job.file_url)) {
        await finishJob(supabase, job.id, "skipped", "The file changed before review started.");
        continue;
      }
      if (document.status !== "pending") {
        await finishJob(supabase, job.id, "skipped", "The document is no longer pending.");
        continue;
      }

      kickDocumentPreviews(document.file_url);

      if (
        shouldEnqueueOcrForUpload({
          fileUrl: document.file_url,
          documentType: job.document_type,
        })
      ) {
        await scanDocumentOcr(supabase, {
          driverId: job.driver_id,
          actorId: null,
          entityType: job.entity_type,
          documentId: job.document_id,
          documentType: job.document_type,
        });
      }

      if (!isAutoReviewDocumentType(job.document_type)) {
        await finishJob(
          supabase,
          job.id,
          "skipped",
          isStructuredDocumentType(job.document_type)
            ? "OCR extraction completed; this document type stays on manual review."
            : "This document type stays on manual review."
        );
        continue;
      }

      const latest = await loadDocument(supabase, job.entity_type, job.document_id);
      const { data: jobRow } = await supabase
        .from("document_auto_review_jobs")
        .select("reason")
        .eq("id", job.id)
        .maybeSingle();
      if (latest?.status === "approved") {
        approved += 1;
        await finishJob(
          supabase,
          job.id,
          "approved",
          jobRow?.reason || "Approved automatically after the document checks."
        );
      } else {
        manual += 1;
        await finishJob(
          supabase,
          job.id,
          "manual",
          jobRow?.reason || "Left for manual review after the automatic checks."
        );
      }
    } catch (error) {
      failed += 1;
      const message = error instanceof Error ? error.message : "Automatic review failed";
      if ((job.attempts || 0) + 1 < 3) {
        await finishJob(supabase, job.id, "queued", message);
      } else {
        await finishJob(supabase, job.id, "failed", message);
      }
    }
  }

  return { processed, approved, manual, failed };
}

export function kickDocumentAutoReview() {
  if (process.env.DISABLE_AUTO_REVIEW === "1") return;
  const state = runnerState();
  if (state.running) return;
  state.running = true;
  void processDocumentAutoReviewQueue(1)
    .catch((error) => {
      console.error("[document-auto-review]", error instanceof Error ? error.message : error);
    })
    .finally(() => {
      state.running = false;
    });
}

export function startDocumentAutoReviewPoller() {
  const state = runnerState();
  if (state.timer) return;
  state.timer = setInterval(() => {
    kickDocumentAutoReview();
  }, 15000);
  kickDocumentAutoReview();
}

export async function rememberAutoReviewReason(
  supabase: any,
  documentId: string,
  entityType: string,
  reason: string
) {
  const { error } = await supabase
    .from("document_auto_review_jobs")
    .update({ reason, updated_at: new Date().toISOString() })
    .eq("document_id", documentId)
    .eq("entity_type", entityType);
  if (error) {
    console.error("[document-auto-review]", error.message);
  }
}
