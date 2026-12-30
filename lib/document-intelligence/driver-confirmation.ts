import { emptyFieldsForType, fieldsForDocumentType, isStructuredDocumentType } from "./field-catalog";
import type { StructuredFields } from "./types";

export type ConfirmationLayerFields = {
  declared?: StructuredFields | null;
  ocr_extracted?: StructuredFields | null;
  admin_confirmed?: StructuredFields | null;
  officially_verified?: StructuredFields | null;
};

const PROTECTED_LAYERS = ["admin_confirmed", "officially_verified"] as const;

export function prefillValueForConfirmation(
  key: string,
  layers: ConfirmationLayerFields
): { value: string | null; source: "declared" | "ocr_extracted" | "empty" } {
  const declared = layers.declared?.[key] ?? null;
  if (declared) return { value: declared, source: "declared" };
  const extracted = layers.ocr_extracted?.[key] ?? null;
  if (extracted) return { value: extracted, source: "ocr_extracted" };
  return { value: null, source: "empty" };
}

export function buildDriverConfirmationPrefill(
  documentType: string,
  layers: ConfirmationLayerFields
): Record<string, { value: string | null; source: "declared" | "ocr_extracted" | "empty"; protectedValue: string | null }> {
  if (!isStructuredDocumentType(documentType)) return {};
  const result: Record<
    string,
    { value: string | null; source: "declared" | "ocr_extracted" | "empty"; protectedValue: string | null }
  > = {};
  for (const field of fieldsForDocumentType(documentType)) {
    const prefill = prefillValueForConfirmation(field.key, layers);
    const protectedValue =
      layers.officially_verified?.[field.key] || layers.admin_confirmed?.[field.key] || null;
    result[field.key] = { ...prefill, protectedValue };
  }
  return result;
}

export function declaredFieldsFromDriverConfirmation(
  documentType: string,
  confirmed: Record<string, string | null | undefined>
): StructuredFields {
  const fields = emptyFieldsForType(documentType);
  for (const field of fieldsForDocumentType(documentType)) {
    const value = confirmed[field.key];
    fields[field.key] = value && String(value).trim() ? String(value).trim() : null;
  }
  return fields;
}

export function driverConfirmationTouchesProtectedLayer(layer: string): boolean {
  return (PROTECTED_LAYERS as readonly string[]).includes(layer);
}

export function profilePrefillFromOcr(input: {
  drivingLicence?: StructuredFields | null;
  proofOfIdentity?: StructuredFields | null;
  proofOfAddress?: StructuredFields | null;
  pcoLicence?: StructuredFields | null;
}): {
  firstName: string | null;
  middleNames: string | null;
  surname: string | null;
  dateOfBirth: string | null;
  address: string | null;
  postcode: string | null;
  drivingLicenceNumber: string | null;
  pcoLicenceNumber: string | null;
} {
  const forenames =
    input.drivingLicence?.forenames ||
    input.pcoLicence?.forenames ||
    input.proofOfIdentity?.full_name ||
    null;
  const forenameParts = (forenames || "").trim().split(/\s+/).filter(Boolean);
  return {
    firstName: forenameParts[0] || null,
    middleNames: forenameParts.length > 1 ? forenameParts.slice(1).join(" ") : null,
    surname: input.drivingLicence?.surname || input.pcoLicence?.surname || null,
    dateOfBirth: input.drivingLicence?.date_of_birth || input.proofOfIdentity?.date_of_birth || null,
    address: input.drivingLicence?.address || input.proofOfAddress?.address || input.pcoLicence?.address || null,
    postcode: input.drivingLicence?.postcode || input.proofOfAddress?.postcode || null,
    drivingLicenceNumber: input.drivingLicence?.licence_number || null,
    pcoLicenceNumber: input.pcoLicence?.licence_number || null,
  };
}
