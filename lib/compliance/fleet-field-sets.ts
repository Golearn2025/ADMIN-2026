import type { StructuredFields } from "@/lib/document-intelligence/types";

type Json = Record<string, unknown>;

/** Keys required for fleet eligibility, queues and auto-approval. Evidence blobs stay out of list loads. */
export const FLEET_FIELD_KEYS = [
  "_exceptions",
  "_classified_as",
  "_classification_mismatch",
  "_extraction_status",
  "_classification_template",
  "_confirmation_kind",
  "_classification_decision",
  "_reviewed",
  "policy_number",
  "issuing_authority",
  "expiry_date",
  "test_date",
  "mot_test_date",
  "first_registration_date",
  "grant_date",
  "licence_number",
  "surname",
  "forenames",
  "full_name",
  "date_of_birth",
  "document_number",
  "vehicle_colour",
  "vehicle_registration",
  "vehicle_make",
  "vehicle_model",
  "permitted_use",
  "hire_and_reward",
  "address",
  "postcode",
  "test_result",
  "covered_vehicle_registrations",
  "year_of_manufacture",
  "account_holder",
  "evidence_date",
  "insurer",
  "insurance_provider",
  "restrictions",
] as const;

export const FLEET_FIELD_SET_SELECT = [
  "document_id",
  "driver_id",
  "vehicle_id",
  "document_type",
  "layer",
  "confirmed_at",
  "extracted_at",
  ...FLEET_FIELD_KEYS.map((key) => `${key}:fields->>${key}`),
].join(", ");

export function compactFieldSetRow(row: Json): Json {
  const fields: StructuredFields = {};
  for (const key of FLEET_FIELD_KEYS) {
    const value = row[key];
    if (value == null || value === "") continue;
    fields[key] = String(value);
  }
  return {
    document_id: row.document_id,
    driver_id: row.driver_id,
    vehicle_id: row.vehicle_id,
    document_type: row.document_type,
    layer: row.layer,
    confirmed_at: row.confirmed_at,
    extracted_at: row.extracted_at,
    fields,
  };
}

export function compactFieldsFromUnknown(raw: unknown): StructuredFields {
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const fields: StructuredFields = {};
  for (const key of FLEET_FIELD_KEYS) {
    const value = source[key];
    if (value == null || value === "") continue;
    fields[key] = String(value);
  }
  return fields;
}
