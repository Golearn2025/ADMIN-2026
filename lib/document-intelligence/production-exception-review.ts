import { applyAdminCorrection, lookupDocumentCorrectionTarget } from "./service";
import { loadProductionExceptionWorkspace } from "./production-exceptions";
import { emptyFieldsForType, isStructuredDocumentType } from "./field-catalog";
import { upsertFieldSet } from "./repositories/compliance.repository";
import type { DocumentEntityType } from "./types";
import type { ShadowReviewAction } from "./shadow/types";

const REVIEW_ACTIONS: ShadowReviewAction[] = [
  "confirm_value",
  "correct_value",
  "confirm_legitimate_difference",
  "request_replacement",
  "request_missing_page",
  "request_supporting_document",
  "mark_official_verification",
  "rescan",
  "save_and_next",
  "undo_last",
];

export function isExceptionReviewAction(value: string): value is ShadowReviewAction {
  return (REVIEW_ACTIONS as string[]).includes(value);
}

function incomingFields(body: {
  fields?: Array<{ fieldKey?: string; value?: string | null }> | Record<string, unknown>;
}) {
  if (!body.fields) return {};
  if (Array.isArray(body.fields)) {
    return Object.fromEntries(
      body.fields
        .filter((item) => item.fieldKey)
        .map((item) => [String(item.fieldKey), item.value == null ? null : String(item.value)])
    );
  }
  return Object.fromEntries(
    Object.entries(body.fields).map(([key, value]) => [key, value == null ? null : String(value)])
  );
}

async function resolveDocument(supabase: any, documentId: string) {
  const driver = await supabase
    .from("driver_documents")
    .select("id, driver_id, document_type")
    .eq("id", documentId)
    .maybeSingle();
  if (driver.data) {
    return {
      entityType: "driver_document" as DocumentEntityType,
      driverId: driver.data.driver_id as string,
      documentType: driver.data.document_type as string,
    };
  }
  const vehicle = await supabase
    .from("vehicle_documents")
    .select("id, vehicle_id, document_type")
    .eq("id", documentId)
    .maybeSingle();
  if (!vehicle.data) return null;
  const target = await lookupDocumentCorrectionTarget(supabase, "vehicle_document", documentId);
  return {
    entityType: "vehicle_document" as DocumentEntityType,
    driverId: target.driverId,
    documentType: vehicle.data.document_type as string,
  };
}

async function latestReviewRows(supabase: any, documentId: string) {
  const { data, error } = await supabase
    .from("document_field_audit")
    .select("id, new_value, created_at, actor_id, field_key, old_value")
    .eq("document_id", documentId)
    .like("new_value", "exception_review:%")
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw new Error(error.message);
  return data || [];
}

export async function loadProductionExceptionDecisions(supabase: any, documentId: string) {
  const rows = await latestReviewRows(supabase, documentId);
  return rows
    .map((row: { new_value: string; created_at: string; field_key: string }) => {
      try {
        const payload = JSON.parse(String(row.new_value).replace(/^exception_review:/, ""));
        return {
          action: payload.action,
          decidedAt: row.created_at,
          fieldKey: payload.fieldKey || null,
        };
      } catch {
        return {
          action: String(row.new_value).replace("exception_review:", ""),
          decidedAt: row.created_at,
          fieldKey: null,
        };
      }
    })
    .filter((row: { action?: string }) => row.action && row.action !== "undo_last");
}

export async function productionExceptionReviewStatus(supabase: any, documentId: string) {
  const rows = await latestReviewRows(supabase, documentId);
  const latest = rows[0];
  if (!latest) return "pending";
  try {
    const payload = JSON.parse(String(latest.new_value).replace(/^exception_review:/, ""));
    return payload.action === "undo_last" ? "pending" : "reviewed";
  } catch {
    return "reviewed";
  }
}

export async function applyProductionExceptionReview(
  supabase: any,
  input: {
    documentId: string;
    action: ShadowReviewAction;
    actorId: string | null;
    fields?: Array<{ fieldKey?: string; value?: string | null }> | Record<string, unknown>;
    correctionReason?: string | null;
    driverId?: string;
    documentType?: string;
    queue?: string;
    reviewStatus?: string;
  }
) {
  const resolved = await resolveDocument(supabase, input.documentId);
  if (!resolved) throw new Error("Document not found");

  const { data: confirmedRow } = await supabase
    .from("document_field_sets")
    .select("fields, organization_id, vehicle_id")
    .eq("document_id", input.documentId)
    .eq("layer", "admin_confirmed")
    .maybeSingle();
  const { data: ocrRow } = await supabase
    .from("document_field_sets")
    .select("organization_id, vehicle_id, document_type, entity_type")
    .eq("document_id", input.documentId)
    .eq("layer", "ocr_extracted")
    .maybeSingle();

  const previousConfirmed = (confirmedRow?.fields || {}) as Record<string, string | null>;
  const writesConfirmed = ["confirm_value", "correct_value", "confirm_legitimate_difference", "save_and_next"].includes(
    input.action
  );

  if (writesConfirmed && isStructuredDocumentType(resolved.documentType)) {
    const incoming = incomingFields(input);
    await applyAdminCorrection(supabase, {
      driverId: resolved.driverId,
      actorId: input.actorId,
      entityType: resolved.entityType,
      documentId: input.documentId,
      documentType: resolved.documentType,
      fields: incoming,
      partial: true,
    });
  }

  if (input.action === "undo_last") {
    const previous = (await latestReviewRows(supabase, input.documentId)).find((row: { new_value: string }) => {
      try {
        const payload = JSON.parse(String(row.new_value).replace(/^exception_review:/, ""));
        return payload.action !== "undo_last";
      } catch {
        return true;
      }
    });
    if (previous) {
      let restored = previousConfirmed;
      try {
        const payload = JSON.parse(String(previous.new_value).replace(/^exception_review:/, ""));
        if (payload.previousConfirmed && typeof payload.previousConfirmed === "object") {
          restored = payload.previousConfirmed;
        }
      } catch {
        restored = previousConfirmed;
      }
      if (isStructuredDocumentType(resolved.documentType)) {
        await upsertFieldSet(supabase, {
          organization_id: ocrRow?.organization_id || confirmedRow?.organization_id,
          driver_id: resolved.driverId,
          vehicle_id: ocrRow?.vehicle_id || confirmedRow?.vehicle_id || null,
          entity_type: resolved.entityType,
          document_id: input.documentId,
          document_type: resolved.documentType,
          layer: "admin_confirmed",
          fields: { ...emptyFieldsForType(resolved.documentType), ...restored },
          source_document_id: input.documentId,
          extracted_at: null,
          confirmed_by: input.actorId,
          confirmed_at: new Date().toISOString(),
        });
      }
    }
  }

  const organizationId = ocrRow?.organization_id || confirmedRow?.organization_id;
  if (organizationId) {
    await supabase.from("document_field_audit").insert({
      organization_id: organizationId,
      driver_id: resolved.driverId,
      document_id: input.documentId,
      entity_type: resolved.entityType,
      document_type: resolved.documentType,
      layer: writesConfirmed ? "admin_confirmed" : "ocr_extracted",
      field_key: "*",
      old_value: null,
      new_value: `exception_review:${JSON.stringify({
        action: input.action,
        correctionReason: input.correctionReason || null,
        previousConfirmed,
      })}`,
      actor_id: input.actorId,
    });
  }

  const workspace = await loadProductionExceptionWorkspace({
    reviewStatus: input.reviewStatus || "pending",
    driverId: input.driverId,
    documentType: input.documentType,
    queue: input.queue,
    page: 1,
    pageSize: 100,
  });
  const nextExceptionId =
    input.action === "save_and_next" || input.action === "confirm_value" || input.action === "correct_value"
      ? workspace.documents.find((row) => row.documentId !== input.documentId)?.documentId || workspace.nextExceptionId
      : null;

  return {
    stored: "supabase",
    overwrittenConfirmed: false,
    nextExceptionId: nextExceptionId === input.documentId ? null : nextExceptionId,
    reviewStatus: input.action === "undo_last" ? "pending" : "reviewed",
  };
}
