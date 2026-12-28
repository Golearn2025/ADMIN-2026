import { formatLicenceLine } from "@/lib/features/drivers/licence-authorities";
import { isStructuredDocumentType } from "./field-catalog";
import type { FieldComparison, StructuredFields } from "./types";

function fieldValue(
  fields: StructuredFields | FieldComparison[] | undefined,
  key: string
): string | null {
  if (!fields) return null;
  if (Array.isArray(fields)) {
    const field = fields.find((item) => item.key === key);
    return field?.operational || field?.confirmed || field?.declared || field?.proposal || field?.extracted || null;
  }
  return fields[key] ?? null;
}

export function mergeDocumentIdentityFields(
  declared?: StructuredFields | null,
  confirmed?: StructuredFields | null,
  extracted?: StructuredFields | null,
  official?: StructuredFields | null
): StructuredFields {
  const merged: StructuredFields = { ...(extracted ?? {}), ...(declared ?? {}) };
  for (const [key, value] of Object.entries(confirmed ?? {})) {
    if (value) merged[key] = value;
  }
  for (const [key, value] of Object.entries(official ?? {})) {
    if (value) merged[key] = value;
  }
  for (const key of Object.keys(merged)) {
    if (key.startsWith("_")) delete merged[key];
  }
  delete merged.mot_test_number;
  return merged;
}

export function formatDocumentIdentityLine(input: {
  documentType: string;
  licenceNumber?: string | null;
  issuingAuthority?: string | null;
  expiryDate?: string | null;
  vehiclePlate?: string | null;
  fields?: StructuredFields | FieldComparison[];
}): string | null {
  const { documentType } = input;
  if (!isStructuredDocumentType(documentType) && documentType !== "electronic_counterpart") {
    return null;
  }

  const licenceNumber =
    fieldValue(input.fields, "licence_number") || input.licenceNumber || null;
  const authority =
    fieldValue(input.fields, "issuing_authority") || input.issuingAuthority || null;
  const expiry =
    fieldValue(input.fields, "expiry_date") ||
    (input.expiryDate ? String(input.expiryDate).slice(0, 10) : null);

  if (documentType === "pco_licence" || documentType === "phv_licence") {
    const line = formatLicenceLine(authority, licenceNumber);
    const plate =
      documentType === "phv_licence"
        ? fieldValue(input.fields, "vehicle_registration") || input.vehiclePlate || null
        : null;
    return [line, plate].filter(Boolean).join(" · ") || "Authority / number not set";
  }

  if (documentType === "driving_licence" || documentType === "electronic_counterpart") {
    return licenceNumber ? `Licence ${licenceNumber}` : "Licence number not set";
  }

  if (documentType === "insurance_certificate") {
    const policy = fieldValue(input.fields, "policy_number");
    const provider = fieldValue(input.fields, "insurance_provider");
    return [policy ? `Certificate ${policy}` : null, provider].filter(Boolean).join(" · ") ||
      "Certificate number not set";
  }

  if (documentType === "mot_certificate") {
    const plate = fieldValue(input.fields, "vehicle_registration") || input.vehiclePlate || null;
    return plate || "Registration not set";
  }

  if (documentType === "v5c_logbook") {
    const plate = fieldValue(input.fields, "vehicle_registration") || input.vehiclePlate || null;
    const keeper = fieldValue(input.fields, "keeper_name");
    return [plate, keeper].filter(Boolean).join(" · ") || "Registration not set";
  }

  if (documentType === "operator_licence") {
    return formatLicenceLine(authority, licenceNumber) || "Operator licence not set";
  }

  if (documentType === "proof_of_identity") {
    return fieldValue(input.fields, "full_name") || "Holder name not set";
  }
  if (documentType === "proof_of_address") {
    return [fieldValue(input.fields, "full_name"), fieldValue(input.fields, "postcode")].filter(Boolean).join(" · ") ||
      "Address evidence not set";
  }
  if (documentType === "bank_statement") {
    return fieldValue(input.fields, "account_holder") || "Account holder not set";
  }
  if (documentType === "hire_agreement") {
    return fieldValue(input.fields, "vehicle_registration") || "Optional hire agreement";
  }

  return expiry;
}
