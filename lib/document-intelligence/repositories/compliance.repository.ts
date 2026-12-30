import type { DataLayer, DocumentEntityType, StructuredFields } from "../types";

export type FieldSetRow = {
  id: string;
  organization_id: string;
  driver_id: string;
  vehicle_id: string | null;
  entity_type: DocumentEntityType;
  document_id: string | null;
  document_type: string;
  layer: DataLayer;
  fields: StructuredFields;
  source_document_id: string | null;
  extracted_at: string | null;
  confirmed_by: string | null;
  confirmed_at: string | null;
};

export type DriverDocumentRow = {
  id: string;
  driver_id: string;
  document_type: string;
  status: string;
  expiry_date: string | null;
  file_url: string | null;
  licence_number: string | null;
  issuing_authority: string | null;
  mime_type: string | null;
};

export type VehicleDocumentRow = {
  id: string;
  vehicle_id: string;
  document_type: string;
  status: string;
  expiry_date: string | null;
  file_url: string | null;
  licence_number: string | null;
  issuing_authority: string | null;
  mime_type: string | null;
};

export type DriverOperatorRow = {
  id: string;
  organization_id: string;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  operator_licence_authority: string | null;
  operator_licence_number: string | null;
  operator_licence_expiry: string | null;
  operator_licence_holder_name: string | null;
  operator_licence_operating_address: string | null;
  operator_licence_issue_date: string | null;
};

export type VehicleRow = {
  id: string;
  driver_id: string;
  license_plate: string | null;
  make: string | null;
  model: string | null;
  year?: number | null;
  model_id?: string | null;
  color_id?: string | null;
};

export async function getDriverOperatorRow(supabase: any, driverId: string) {
  const { data, error } = await supabase
    .from("admin_drivers_list_v4")
    .select(
      "id, organization_id, first_name, last_name, phone, operator_licence_authority, operator_licence_number, operator_licence_expiry, operator_licence_holder_name, operator_licence_operating_address, operator_licence_issue_date"
    )
    .eq("id", driverId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as DriverOperatorRow | null;
}

export async function listDriverDocuments(supabase: any, driverId: string) {
  const { data, error } = await supabase
    .from("driver_documents")
    .select(
      "id, driver_id, document_type, status, expiry_date, file_url, licence_number, issuing_authority, mime_type"
    )
    .eq("driver_id", driverId);
  if (error) throw new Error(error.message);
  return (data ?? []) as DriverDocumentRow[];
}

export async function listVehicles(supabase: any, driverId: string) {
  const rich = await supabase
    .from("vehicles")
    .select("id, driver_id, license_plate, make, model, year, model_id, color_id")
    .eq("driver_id", driverId)
    .is("deleted_at", null);
  if (!rich.error) return (rich.data ?? []) as VehicleRow[];
  const { data, error } = await supabase
    .from("vehicles")
    .select("id, driver_id, license_plate, make, model")
    .eq("driver_id", driverId)
    .is("deleted_at", null);
  if (error) throw new Error(error.message);
  return (data ?? []) as VehicleRow[];
}

export async function listVehicleDocuments(supabase: any, vehicleIds: string[]) {
  if (vehicleIds.length === 0) return [] as VehicleDocumentRow[];
  const { data, error } = await supabase
    .from("vehicle_documents")
    .select(
      "id, vehicle_id, document_type, status, expiry_date, file_url, licence_number, issuing_authority, mime_type"
    )
    .in("vehicle_id", vehicleIds);
  if (error) throw new Error(error.message);
  return (data ?? []) as VehicleDocumentRow[];
}

export async function listFieldSets(supabase: any, driverId: string) {
  const { data, error } = await supabase
    .from("document_field_sets")
    .select("*")
    .eq("driver_id", driverId);
  if (error) throw new Error(error.message);
  return (data ?? []) as FieldSetRow[];
}

export async function upsertFieldSet(
  supabase: any,
  row: Omit<FieldSetRow, "id"> & { id?: string }
) {
  const payload = {
    organization_id: row.organization_id,
    driver_id: row.driver_id,
    vehicle_id: row.vehicle_id,
    entity_type: row.entity_type,
    document_id: row.document_id,
    document_type: row.document_type,
    layer: row.layer,
    fields: row.fields,
    source_document_id: row.source_document_id,
    extracted_at: row.extracted_at,
    confirmed_by: row.confirmed_by,
    confirmed_at: row.confirmed_at,
    updated_at: new Date().toISOString(),
  };

  if (row.entity_type === "operator_licence") {
    const existing = await supabase
      .from("document_field_sets")
      .select("id")
      .eq("driver_id", row.driver_id)
      .eq("entity_type", "operator_licence")
      .eq("layer", row.layer)
      .maybeSingle();
    if (existing.error) throw new Error(existing.error.message);
    if (existing.data?.id) {
      const { error } = await supabase
        .from("document_field_sets")
        .update(payload)
        .eq("id", existing.data.id);
      if (error) throw new Error(error.message);
      return;
    }
  } else if (row.document_id) {
    const existing = await supabase
      .from("document_field_sets")
      .select("id")
      .eq("document_id", row.document_id)
      .eq("layer", row.layer)
      .maybeSingle();
    if (existing.error) throw new Error(existing.error.message);
    if (existing.data?.id) {
      const { error } = await supabase
        .from("document_field_sets")
        .update(payload)
        .eq("id", existing.data.id);
      if (error) throw new Error(error.message);
      return;
    }
  }

  const { error } = await supabase.from("document_field_sets").insert(payload);
  if (error) throw new Error(error.message);
}

export async function insertFieldAudit(
  supabase: any,
  rows: Array<{
    organization_id: string;
    driver_id: string;
    document_id: string | null;
    entity_type: string;
    document_type: string;
    layer: string;
    field_key: string;
    old_value: string | null;
    new_value: string | null;
    actor_id: string | null;
  }>
) {
  if (rows.length === 0) return;
  const { error } = await supabase.from("document_field_audit").insert(rows);
  if (error) throw new Error(error.message);
}

export async function updateDriverDocumentColumns(
  supabase: any,
  documentId: string,
  patch: { licence_number?: string | null; issuing_authority?: string | null; expiry_date?: string | null }
) {
  const { error } = await supabase
    .from("driver_documents")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", documentId);
  if (error) throw new Error(error.message);
}

export async function updateVehicleDocumentColumns(
  supabase: any,
  documentId: string,
  patch: { licence_number?: string | null; issuing_authority?: string | null; expiry_date?: string | null }
) {
  const { error } = await supabase
    .from("vehicle_documents")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", documentId);
  if (error) throw new Error(error.message);
}

export async function updateOperatorLicenceColumns(
  supabase: any,
  driverId: string,
  patch: Record<string, string | null>
) {
  const { error } = await supabase
    .from("drivers")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", driverId);
  if (error) throw new Error(error.message);
}

export async function listDvlaChecks(supabase: any, driverId: string) {
  const { data, error } = await supabase
    .from("dvla_licence_checks")
    .select(
      "id, document_id, code_expires_at, used_at, verification_date, verification_result, created_at"
    )
    .eq("driver_id", driverId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function insertDvlaCheck(
  supabase: any,
  row: {
    organization_id: string;
    driver_id: string;
    document_id: string | null;
    code_ciphertext: string;
    code_expires_at: string;
    created_by: string;
  }
) {
  const { data, error } = await supabase
    .from("dvla_licence_checks")
    .insert({
      ...row,
      verification_result: "pending",
    })
    .select(
      "id, document_id, code_expires_at, used_at, verification_date, verification_result, created_at"
    )
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function getDvlaCheck(supabase: any, checkId: string) {
  const { data, error } = await supabase
    .from("dvla_licence_checks")
    .select("*")
    .eq("id", checkId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function findLatestOcrJob(supabase: any, documentId: string) {
  const { data, error } = await supabase
    .from("document_ocr_jobs")
    .select("id, status, attempt, updated_at")
    .eq("document_id", documentId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as { id: string; status: string; attempt: number; updated_at: string } | null;
}

export async function insertOcrJob(
  supabase: any,
  row: {
    organization_id: string;
    driver_id: string;
    document_id: string;
    entity_type: "driver_document" | "vehicle_document";
    document_type: string;
    provider_id: string;
    status: "queued" | "processing" | "completed" | "failed" | "skipped";
    attempt: number;
    error_message: string | null;
  }
) {
  const { data, error } = await supabase
    .from("document_ocr_jobs")
    .insert(row)
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return data as { id: string };
}

export async function updateOcrJob(
  supabase: any,
  jobId: string,
  patch: {
    status: "queued" | "processing" | "completed" | "failed" | "skipped";
    error_message: string | null;
    provider_id?: string;
  }
) {
  const { error } = await supabase
    .from("document_ocr_jobs")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", jobId);
  if (error) throw new Error(error.message);
}

export async function markDvlaCheckUsed(
  supabase: any,
  checkId: string,
  patch: {
    used_at: string;
    verification_date: string;
    verification_result: string;
    notes: string | null;
  }
) {
  const { data, error } = await supabase
    .from("dvla_licence_checks")
    .update(patch)
    .eq("id", checkId)
    .is("used_at", null)
    .select(
      "id, document_id, code_expires_at, used_at, verification_date, verification_result, created_at"
    )
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}
