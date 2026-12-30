import { insertFieldAudit } from "./repositories/compliance.repository";
import type { DocumentEntityType } from "./types";

export type ApproveDocumentInput = {
  entityType: DocumentEntityType;
  documentId: string;
  actorId: string | null;
  reason: string;
  requirePending?: boolean;
};

export type ApproveDocumentResult = {
  approved: boolean;
  alreadyApproved: boolean;
  skipped: boolean;
  skipReason: string | null;
  documentId: string;
  entityType: DocumentEntityType;
  documentType: string | null;
  driverId: string | null;
  oldStatus: string | null;
};

function tableFor(entityType: DocumentEntityType) {
  return entityType === "driver_document" ? "driver_documents" : "vehicle_documents";
}

export async function approveDocumentWithAudit(
  supabase: any,
  input: ApproveDocumentInput
): Promise<ApproveDocumentResult> {
  const table = tableFor(input.entityType);
  const select =
    input.entityType === "driver_document"
      ? "id, driver_id, document_type, status"
      : "id, vehicle_id, document_type, status";
  const { data: document, error } = await supabase.from(table).select(select).eq("id", input.documentId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!document) {
    return {
      approved: false,
      alreadyApproved: false,
      skipped: true,
      skipReason: "Document not found.",
      documentId: input.documentId,
      entityType: input.entityType,
      documentType: null,
      driverId: null,
      oldStatus: null,
    };
  }

  let driverId = input.entityType === "driver_document" ? (document.driver_id as string) : null;
  if (!driverId && document.vehicle_id) {
    const { data: vehicle, error: vehicleError } = await supabase
      .from("vehicles")
      .select("driver_id")
      .eq("id", document.vehicle_id)
      .maybeSingle();
    if (vehicleError) throw new Error(vehicleError.message);
    driverId = vehicle?.driver_id ?? null;
  }
  if (!driverId) {
    return {
      approved: false,
      alreadyApproved: false,
      skipped: true,
      skipReason: "The document is not linked to a driver.",
      documentId: input.documentId,
      entityType: input.entityType,
      documentType: document.document_type,
      driverId: null,
      oldStatus: document.status,
    };
  }

  const oldStatus = String(document.status || "");
  if (oldStatus === "approved") {
    return {
      approved: false,
      alreadyApproved: true,
      skipped: true,
      skipReason: "The document is already approved.",
      documentId: input.documentId,
      entityType: input.entityType,
      documentType: document.document_type,
      driverId,
      oldStatus,
    };
  }
  if (input.requirePending !== false && oldStatus !== "pending") {
    return {
      approved: false,
      alreadyApproved: false,
      skipped: true,
      skipReason: "The document is no longer pending.",
      documentId: input.documentId,
      entityType: input.entityType,
      documentType: document.document_type,
      driverId,
      oldStatus,
    };
  }

  const { data: driver, error: driverError } = await supabase
    .from("drivers")
    .select("id, organization_id")
    .eq("id", driverId)
    .maybeSingle();
  if (driverError) throw new Error(driverError.message);
  if (!driver?.organization_id) throw new Error("Driver organization is missing");

  const reviewedAt = new Date().toISOString();
  const { data: updated, error: updateError } = await supabase
    .from(table)
    .update({
      status: "approved",
      reviewed_by: input.actorId,
      reviewed_at: reviewedAt,
    })
    .eq("id", input.documentId)
    .eq("status", oldStatus)
    .select("id, status")
    .maybeSingle();
  if (updateError) throw new Error(updateError.message);
  if (!updated || updated.status !== "approved") {
    return {
      approved: false,
      alreadyApproved: false,
      skipped: true,
      skipReason: "The document status changed before approval.",
      documentId: input.documentId,
      entityType: input.entityType,
      documentType: document.document_type,
      driverId,
      oldStatus,
    };
  }

  const { error: logError } = await supabase.from("document_status_logs").insert({
    organization_id: driver.organization_id,
    document_id: input.documentId,
    entity_type: input.entityType,
    old_status: oldStatus,
    new_status: "approved",
    changed_by: input.actorId,
    reason: input.reason,
  });
  if (logError) throw new Error(logError.message);

  await insertFieldAudit(supabase, [
    {
      organization_id: driver.organization_id,
      driver_id: driverId,
      document_id: input.documentId,
      entity_type: input.entityType,
      document_type: document.document_type,
      layer: "admin_confirmed",
      field_key: "_auto_approval",
      old_value: oldStatus,
      new_value: `auto_approval:${JSON.stringify({
        approved_at: reviewedAt,
        reason: input.reason,
        official_verification_unchanged: true,
      })}`,
      actor_id: input.actorId,
    },
  ]);

  return {
    approved: true,
    alreadyApproved: false,
    skipped: false,
    skipReason: null,
    documentId: input.documentId,
    entityType: input.entityType,
    documentType: document.document_type,
    driverId,
    oldStatus,
  };
}
