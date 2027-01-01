import {
  applyClassificationDecision,
  buildClassificationDecision,
  canMoveToSlot,
  CLASSIFICATION_KEY,
  readClassificationDecision,
  slotEntity,
  type ClassificationAction,
  type ClassificationDecision,
} from "./classification-review";
import { getDriverOperatorRow, insertFieldAudit, listFieldSets, listVehicles, upsertFieldSet, type FieldSetRow } from "./repositories/compliance.repository";

type Entity = "driver_document" | "vehicle_document";
const table = (entity: Entity) => (entity === "driver_document" ? "driver_documents" : "vehicle_documents");

export async function decideClassification(
  supabase: any,
  input: {
    driverId: string;
    actorId: string;
    entityType: Entity;
    documentId: string;
    action: ClassificationAction;
    type?: string | null;
    vehicleId?: string | null;
    note?: string | null;
  }
): Promise<{ documentId: string; documentType: string }> {
  const driver = await getDriverOperatorRow(supabase, input.driverId);
  if (!driver) throw new Error("Driver not found");
  const vehicles = await listVehicles(supabase, input.driverId);
  const { data: doc, error } = await supabase.from(table(input.entityType)).select("*").eq("id", input.documentId).maybeSingle();
  if (error) throw new Error(error.message);
  const owned = doc && (input.entityType === "driver_document" ? doc.driver_id === input.driverId : vehicles.some((v) => v.id === doc.vehicle_id));
  if (!owned) throw new Error("Document not found");
  if (!doc.file_url) throw new Error("This slot has no file");

  const sets = await listFieldSets(supabase, input.driverId);
  const layer = (id: string, name: string) => sets.find((row) => row.document_id === id && row.layer === name);
  const ocr = layer(doc.id, "ocr_extracted");
  const confirmed = layer(doc.id, "admin_confirmed");
  const previous = readClassificationDecision(confirmed?.fields, doc.file_url, doc.document_type);
  const now = new Date().toISOString();
  const note = input.note?.trim() || null;
  if (input.action === "request_replacement" && !note) throw new Error("Enter a reason for the replacement");

  const audit = (documentId: string, entityType: Entity, documentType: string, decision: ClassificationDecision, extra: object = {}) =>
    insertFieldAudit(supabase, [
      {
        organization_id: driver.organization_id,
        driver_id: input.driverId,
        document_id: documentId,
        entity_type: entityType,
        document_type: documentType,
        layer: "classification_review",
        field_key: "document_type",
        old_value: JSON.stringify({ slot: doc.document_type, status: doc.status, ocr: decision.ocrClassifiedAs, extraction: decision.ocrExtractionStatus, previous: previous?.type || null }),
        new_value: JSON.stringify({ ...decision, ...extra }),
        actor_id: input.actorId,
      },
    ]);

  const saveDecision = async (target: { id: string; entity: Entity; type: string; vehicleId: string | null }, existing: FieldSetRow | undefined, decision: ClassificationDecision, keepConfirmation: boolean) =>
    upsertFieldSet(supabase, {
      organization_id: driver.organization_id,
      driver_id: input.driverId,
      vehicle_id: target.vehicleId,
      entity_type: target.entity,
      document_id: target.id,
      document_type: target.type,
      layer: "admin_confirmed",
      fields: { ...(existing?.fields || {}), [CLASSIFICATION_KEY]: JSON.stringify(decision) },
      source_document_id: target.id,
      extracted_at: null,
      confirmed_by: keepConfirmation ? existing?.confirmed_by ?? null : input.actorId,
      confirmed_at: keepConfirmation ? existing?.confirmed_at ?? null : now,
    });

  const project = async (target: { id: string; entity: Entity; type: string; vehicleId: string | null }, existing: FieldSetRow | undefined, decision: ClassificationDecision) =>
    upsertFieldSet(supabase, {
      organization_id: driver.organization_id,
      driver_id: input.driverId,
      vehicle_id: target.vehicleId,
      entity_type: target.entity,
      document_id: target.id,
      document_type: target.type,
      layer: "ocr_extracted",
      fields: applyClassificationDecision(existing?.fields || {}, decision),
      source_document_id: target.id,
      extracted_at: existing?.extracted_at ?? null,
      confirmed_by: null,
      confirmed_at: null,
    });

  const base = { fileUrl: doc.file_url, ocr: ocr?.fields || {}, previous, actorId: input.actorId, at: now, note };
  const source = { id: doc.id as string, entity: input.entityType, type: doc.document_type as string, vehicleId: (doc.vehicle_id as string) || null };

  if (input.action === "move") {
    const type = String(input.type || "");
    const entity = slotEntity(type);
    if (!entity) throw new Error("Choose a valid slot");
    const vehicleId = entity === "vehicle_document" ? source.vehicleId || input.vehicleId || (vehicles.length === 1 ? vehicles[0].id : null) : null;
    if (entity === "vehicle_document" && !vehicles.some((v) => v.id === vehicleId)) throw new Error("Choose the vehicle for this document");
    const owner = entity === "driver_document" ? { driver_id: input.driverId } : { vehicle_id: vehicleId };
    const { data: target, error: targetError } = await supabase.from(table(entity)).select("*").match({ ...owner, document_type: type }).maybeSingle();
    if (targetError) throw new Error(targetError.message);
    const allowed = canMoveToSlot({ from: source.type, to: type, target });
    if (!allowed.ok) throw new Error(allowed.error);
    const decision = buildClassificationDecision({ ...base, action: "move", slot: type, type });

    const file = { file_url: doc.file_url, file_name: doc.file_name, file_size: doc.file_size, mime_type: doc.mime_type, upload_date: doc.upload_date };
    const metadata = { ...(target?.metadata || {}), moved_from: { document_id: doc.id, document_type: source.type, status: doc.status, at: now } };
    const values = { ...file, status: "pending", reviewed_by: null, reviewed_at: null, rejection_reason: null, expiry_date: null, licence_number: null, issuing_authority: null, metadata };
    const written = target
      ? await supabase.from(table(entity)).update(values).eq("id", target.id).is("file_url", null).select("id").maybeSingle()
      : await supabase.from(table(entity)).insert({ ...owner, document_type: type, ...(entity === "driver_document" ? { document_category: "driver" } : {}), ...values }).select("id").single();
    if (written.error) throw new Error(written.error.message);
    if (!written.data) throw new Error("That slot was filled by someone else. Nothing was moved.");

    const destination = { id: written.data.id as string, entity, type, vehicleId };
    await audit(destination.id, entity, type, decision, { from: source.type, previousConfirmed: confirmed?.fields || null });
    await saveDecision(destination, undefined, decision, true);
    await project(destination, undefined, decision);

    // Keep the source row and its history; only the file reference leaves the slot.
    const cleared = await supabase
      .from(table(source.entity))
      .update({
        file_url: null, file_name: null, file_size: null, mime_type: null, status: "pending", reviewed_by: null, reviewed_at: null,
        expiry_date: null, licence_number: null, issuing_authority: null,
        metadata: { ...(doc.metadata || {}), moved_to: { document_id: destination.id, document_type: type, previous_status: doc.status, at: now, ...file } },
      })
      .eq("id", doc.id)
      .eq("file_url", doc.file_url);
    if (cleared.error) throw new Error(cleared.error.message);
    for (const row of sets.filter((item) => item.document_id === doc.id && item.layer !== "officially_verified")) {
      const { error: clearError } = await supabase.from("document_field_sets").update({ fields: {}, confirmed_at: null, confirmed_by: null, extracted_at: null, updated_at: now }).eq("id", row.id);
      if (clearError) throw new Error(clearError.message);
    }
    await audit(doc.id, source.entity, source.type, decision, { movedTo: destination.id, previousFields: sets.filter((item) => item.document_id === doc.id).map((item) => ({ layer: item.layer, fields: item.fields })) });
    return { documentId: destination.id, documentType: type };
  }

  const decision = buildClassificationDecision({ ...base, action: input.action, slot: source.type, type: input.type });
  await audit(doc.id, source.entity, source.type, decision);
  await saveDecision(source, confirmed, decision, true);
  if (input.action === "request_replacement") {
    const { error: rejectError } = await supabase
      .from(table(source.entity))
      .update({ status: "rejected", reviewed_by: input.actorId, reviewed_at: now, rejection_reason: note, replacement_reason: note })
      .eq("id", doc.id);
    if (rejectError) throw new Error(rejectError.message);
  } else {
    await project(source, ocr, decision);
  }
  return { documentId: doc.id, documentType: source.type };
}

export async function listDocumentHistory(supabase: any, driverId: string, documentId: string) {
  const { data, error } = await supabase
    .from("document_field_audit")
    .select("id, layer, field_key, old_value, new_value, created_at")
    .eq("driver_id", driverId)
    .eq("document_id", documentId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return data || [];
}
