import { londonToday } from "@/lib/compliance/mot-due";
import { evaluateAutoApproval, type AutoApprovalContext, type AutoApprovalEvaluation } from "./auto-approval-evaluator";
import { looksUnreadable, normalizeDateValue } from "./normalize";
import type { ShadowException } from "./shadow/types";
import type { DocumentEntityType, StructuredFields } from "./types";

function text(value: unknown) {
  if (value == null) return null;
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const joined = [record.line1, record.address, record.formatted, record.postcode]
      .map((part) => (part == null ? "" : String(part).trim()))
      .filter(Boolean)
      .join(", ");
    return joined || null;
  }
  const next = String(value).trim();
  return next && next !== "[object Object]" ? next : null;
}

function fieldsOf(raw: unknown): StructuredFields {
  const source = (raw || {}) as Record<string, unknown>;
  const next: StructuredFields = {};
  for (const [key, value] of Object.entries(source)) next[key] = value == null ? null : String(value);
  return next;
}

function parseExceptions(fields: StructuredFields): ShadowException[] {
  try {
    const parsed = JSON.parse(fields._exceptions || "[]");
    return Array.isArray(parsed) ? (parsed as ShadowException[]) : [];
  } catch {
    return [];
  }
}

function iso(value: string | null | undefined) {
  if (!value) return null;
  return normalizeDateValue(value) || (/^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null);
}

function present(fields: StructuredFields, key: string) {
  const value = fields[key];
  return Boolean(value && String(value).trim() && !looksUnreadable(String(value)));
}

async function loadLayer(supabase: any, documentId: string, layer: string) {
  const { data, error } = await supabase
    .from("document_field_sets")
    .select("fields")
    .eq("document_id", documentId)
    .eq("layer", layer)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return fieldsOf(data?.fields);
}

export async function hasOcrExtraction(supabase: any, documentId: string) {
  const { data, error } = await supabase
    .from("document_field_sets")
    .select("id")
    .eq("document_id", documentId)
    .eq("layer", "ocr_extracted")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return Boolean(data?.id);
}

export async function loadAutoApprovalContext(
  supabase: any,
  input: {
    driverId: string;
    entityType: DocumentEntityType;
    documentId: string;
    documentType: string;
    today?: string;
  }
): Promise<AutoApprovalContext | null> {
  const table = input.entityType === "driver_document" ? "driver_documents" : "vehicle_documents";
  const select =
    input.entityType === "driver_document"
      ? "id, driver_id, document_type, status, file_url, licence_number, issuing_authority, expiry_date"
      : "id, vehicle_id, document_type, status, file_url, licence_number, issuing_authority, expiry_date";
  const { data: document, error } = await supabase.from(table).select(select).eq("id", input.documentId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!document) return null;

  const vehicleId = input.entityType === "vehicle_document" ? text(document.vehicle_id) : null;
  const [{ data: driver }, { data: register }, { data: vehicle }, ocr, declared, confirmed] = await Promise.all([
    supabase.from("drivers").select("id, first_name, last_name").eq("id", input.driverId).maybeSingle(),
    supabase
      .from("compliance_driver_register")
      .select("date_of_birth, address, postcode")
      .eq("driver_id", input.driverId)
      .maybeSingle(),
    vehicleId
      ? supabase.from("vehicles").select("id, license_plate, year").eq("id", vehicleId).maybeSingle()
      : supabase.from("vehicles").select("id, license_plate, year").eq("driver_id", input.driverId).limit(1).maybeSingle(),
    loadLayer(supabase, input.documentId, "ocr_extracted"),
    loadLayer(supabase, input.documentId, "declared"),
    loadLayer(supabase, input.documentId, "admin_confirmed"),
  ]);

  const resolvedVehicleId = vehicleId || text(vehicle?.id);
  const [{ data: pcoDoc }, { data: dlDoc }, { data: phvDoc }, { data: v5cDoc }] = await Promise.all([
    supabase
      .from("driver_documents")
      .select("id, licence_number, issuing_authority")
      .eq("driver_id", input.driverId)
      .eq("document_type", "pco_licence")
      .maybeSingle(),
    supabase
      .from("driver_documents")
      .select("id, licence_number, status, expiry_date")
      .eq("driver_id", input.driverId)
      .eq("document_type", "driving_licence")
      .maybeSingle(),
    resolvedVehicleId
      ? supabase
          .from("vehicle_documents")
          .select("id, issuing_authority")
          .eq("vehicle_id", resolvedVehicleId)
          .eq("document_type", "phv_licence")
          .maybeSingle()
      : Promise.resolve({ data: null }),
    resolvedVehicleId
      ? supabase
          .from("vehicle_documents")
          .select("id")
          .eq("vehicle_id", resolvedVehicleId)
          .eq("document_type", "v5c_logbook")
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const [pcoOcr, dlOcr, phvOcr, v5cOcr] = await Promise.all([
    pcoDoc?.id ? loadLayer(supabase, pcoDoc.id, "ocr_extracted") : Promise.resolve({} as StructuredFields),
    dlDoc?.id ? loadLayer(supabase, dlDoc.id, "ocr_extracted") : Promise.resolve({} as StructuredFields),
    phvDoc?.id ? loadLayer(supabase, phvDoc.id, "ocr_extracted") : Promise.resolve({} as StructuredFields),
    v5cDoc?.id ? loadLayer(supabase, v5cDoc.id, "ocr_extracted") : Promise.resolve({} as StructuredFields),
  ]);

  const today = input.today || londonToday();
  const dlExpiry = iso(dlOcr.expiry_date || dlDoc?.expiry_date || null);
  const dlReady = Boolean(
    (dlOcr.licence_number || dlDoc?.licence_number) &&
      present(dlOcr, "surname") &&
      iso(dlOcr.date_of_birth || null) &&
      dlExpiry &&
      dlExpiry >= today
  );

  return {
    documentId: input.documentId,
    documentType: input.documentType,
    status: text(document.status),
    template: ocr._classification_template || null,
    classifiedAs: ocr._classified_as || null,
    classificationMismatch: ocr._classification_mismatch === "true",
    ocrFields: ocr,
    declaredFields: declared,
    confirmedFields: confirmed,
    exceptions: parseExceptions(ocr),
    profileSurname: text(driver?.last_name),
    profileForenames: text(driver?.first_name),
    profileDateOfBirth: text(register?.date_of_birth),
    profileAddress: text(register?.address),
    profilePostcode: text(register?.postcode),
    driverLicenceNumber: text(dlDoc?.licence_number) || text(dlOcr.licence_number),
    driverAuthority: text(pcoOcr.issuing_authority) || text(pcoDoc?.issuing_authority),
    vehicleAuthority: text(phvOcr.issuing_authority) || text(phvDoc?.issuing_authority),
    vehiclePlate: text(vehicle?.license_plate),
    firstRegistrationDate: text(v5cOcr.first_registration_date),
    licenceGrantDate: text(phvOcr.grant_date),
    declaredVehicleYear: text(vehicle?.year),
    drivingLicenceSatisfiesIdentity: dlReady,
    today,
  };
}

export async function evaluateDocumentAutoApproval(
  supabase: any,
  input: {
    driverId: string;
    entityType: DocumentEntityType;
    documentId: string;
    documentType: string;
    today?: string;
  }
): Promise<AutoApprovalEvaluation | null> {
  const context = await loadAutoApprovalContext(supabase, input);
  if (!context) return null;
  return evaluateAutoApproval(context);
}
