import { readClassificationDecision } from "./classification-review";
import { createAdminClient } from "@/lib/supabase/admin";
import { evaluateDocumentAutoApproval, hasOcrExtraction } from "./auto-approval-context";
import { approveDocumentWithAudit } from "./approve-document";
import { scanDocumentOcr } from "./service";
import { kickDocumentPreviews } from "./preview-ensure";
import type { DocumentEntityType } from "./types";
import { isStructuredDocumentType } from "./field-catalog";
import { shouldEnqueueOcrForUpload } from "./ocr-upload-trigger";
import type { AutoApprovalLane } from "./auto-approval-matrix";
import { documentAutoApprovalEnabled } from "./document-pipeline-flags";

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

export type MatrixReviewDecision = {
  action: "approve" | "manual" | "skip";
  reason: string;
  expiryDate: string | null;
  lane: AutoApprovalLane | null;
  officialVerificationOutstanding: boolean;
};

function runnerState() {
  const globalState = globalThis as RunnerGlobal;
  if (!globalState.__vlDocumentAutoReview) {
    globalState.__vlDocumentAutoReview = { running: false, timer: null };
  }
  return globalState.__vlDocumentAutoReview;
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

function jobStatusForLane(lane: AutoApprovalLane | null, approved: boolean): "approved" | "manual" | "skipped" {
  if (approved) return "approved";
  if (lane === "optional_or_ocr_limitation") return "skipped";
  return "manual";
}

async function maybeScan(
  supabase: any,
  input: {
    driverId: string;
    actorId: string | null;
    entityType: DocumentEntityType;
    documentId: string;
    documentType: string;
    fileUrl: string | null;
  }
) {
  if (
    !shouldEnqueueOcrForUpload({
      fileUrl: input.fileUrl,
      documentType: input.documentType,
    })
  ) {
    return;
  }
  if (await hasOcrExtraction(supabase, input.documentId)) return;
  await scanDocumentOcr(supabase, {
    driverId: input.driverId,
    actorId: input.actorId,
    entityType: input.entityType,
    documentId: input.documentId,
    documentType: input.documentType,
  });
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
): Promise<MatrixReviewDecision> {
  const document = await loadDocument(supabase, input.entityType, input.documentId);
  if (!document) {
    return {
      action: "skip",
      reason: "Document not found.",
      expiryDate: null,
      lane: null,
      officialVerificationOutstanding: false,
    };
  }

  await maybeScan(supabase, {
    driverId: input.driverId,
    actorId: input.actorId,
    entityType: input.entityType,
    documentId: input.documentId,
    documentType: input.documentType,
    fileUrl: document.file_url,
  });

  const evaluation = await evaluateDocumentAutoApproval(supabase, input);
  if (!evaluation) {
    return {
      action: "manual",
      reason: "The scanned document could not be loaded.",
      expiryDate: null,
      lane: null,
      officialVerificationOutstanding: false,
    };
  }

  const expiryDate = document.expiry_date;
  if ((document.status || "").toLowerCase() !== "pending") {
    return {
      action: "skip",
      reason: "The document is no longer pending.",
      expiryDate,
      lane: evaluation.lane,
      officialVerificationOutstanding: evaluation.officialVerificationOutstanding,
    };
  }

  const { data: reviewedSet } = await supabase
    .from("document_field_sets")
    .select("fields")
    .eq("document_id", input.documentId)
    .eq("layer", "admin_confirmed")
    .maybeSingle();
  if (readClassificationDecision(reviewedSet?.fields, document.file_url, input.documentType)) {
    return {
      action: "manual",
      reason: "An administrator classified this document. It stays in manual review.",
      expiryDate,
      lane: evaluation.lane,
      officialVerificationOutstanding: evaluation.officialVerificationOutstanding,
    };
  }

  if (evaluation.autoApprovable) {
    if (!documentAutoApprovalEnabled()) {
      return {
        action: "manual",
        reason: "Automatic approval is disabled. OCR proposals are ready for administrator review.",
        expiryDate,
        lane: evaluation.lane,
        officialVerificationOutstanding: evaluation.officialVerificationOutstanding,
      };
    }
    const officialNote = evaluation.officialVerificationOutstanding
      ? " Official DVLA verification remains outstanding."
      : "";
    const result = await approveDocumentWithAudit(supabase, {
      entityType: input.entityType,
      documentId: input.documentId,
      actorId: input.actorId,
      reason: `Auto-approved: ${evaluation.reasons.join(" ")}${officialNote}`.trim(),
    });
    if (result.approved || result.alreadyApproved) {
      return {
        action: "approve",
        reason: `Auto-approved: ${evaluation.reasons.join(" ")}${officialNote}`.trim(),
        expiryDate,
        lane: evaluation.lane,
        officialVerificationOutstanding: evaluation.officialVerificationOutstanding,
      };
    }
    return {
      action: "manual",
      reason: result.skipReason || "Automatic approval could not be applied.",
      expiryDate,
      lane: evaluation.lane,
      officialVerificationOutstanding: evaluation.officialVerificationOutstanding,
    };
  }

  if (evaluation.lane === "optional_or_ocr_limitation") {
    return {
      action: "skip",
      reason: evaluation.reasons[0] || "Optional document or OCR limitation. This is not treated as an invalid document.",
      expiryDate,
      lane: evaluation.lane,
      officialVerificationOutstanding: evaluation.officialVerificationOutstanding,
    };
  }

  if (!isStructuredDocumentType(input.documentType) && evaluation.lane === "admin_decision") {
    return {
      action: "skip",
      reason: "This document type stays on manual review.",
      expiryDate,
      lane: evaluation.lane,
      officialVerificationOutstanding: evaluation.officialVerificationOutstanding,
    };
  }

  return {
    action: "manual",
    reason: evaluation.reasons[0] || "Left for administrator review after the matrix checks.",
    expiryDate,
    lane: evaluation.lane,
    officialVerificationOutstanding: evaluation.officialVerificationOutstanding,
  };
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

      const decision = await reviewScannedDocument(supabase, {
        driverId: job.driver_id,
        actorId: null,
        entityType: job.entity_type,
        documentId: job.document_id,
        documentType: job.document_type,
      });

      if (decision.action === "approve") {
        approved += 1;
        await finishJob(supabase, job.id, "approved", decision.reason);
      } else if (decision.action === "skip") {
        await finishJob(supabase, job.id, jobStatusForLane(decision.lane, false), decision.reason);
      } else {
        manual += 1;
        await finishJob(supabase, job.id, "manual", decision.reason);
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
  if (!documentAutoApprovalEnabled()) return;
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
