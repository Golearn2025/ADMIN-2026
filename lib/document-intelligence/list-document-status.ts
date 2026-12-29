import { compareFieldLayers } from "./comparison";
import { emptyFieldsForType, isStructuredDocumentType } from "./field-catalog";
import { resolveDocumentStatusDimensions, type DocumentStatusDimensions } from "./document-status-dimensions";
import type { FieldComparison, MotOperatorDue, StructuredFields } from "./types";

export type ListDocumentStatusInput = {
  documentId?: string | null;
  documentType: string;
  status?: string | null;
  fileUrl?: string | null;
  expiryDate?: string | null;
  licenceNumber?: string | null;
  issuingAuthority?: string | null;
  vehiclePlate?: string | null;
  declared?: StructuredFields | null;
  extracted?: StructuredFields | null;
  confirmed?: StructuredFields | null;
  official?: StructuredFields | null;
  extractedAt?: string | null;
  confirmedAt?: string | null;
  officialSourceDocumentId?: string | null;
  officialStatus?: string | null;
  motDue?: MotOperatorDue | null;
};

function hasAnyField(fields?: StructuredFields | null) {
  return Boolean(fields && Object.values(fields).some((value) => Boolean(value && String(value).trim())));
}

/** PostgREST rejects oversized `.in(document_id, …)` lists; keep each query bounded. */
export const FIELD_SET_QUERY_CHUNK = 80;

export function chunkDocumentIds(ids: string[], size = FIELD_SET_QUERY_CHUNK): string[][] {
  const unique = [...new Set(ids.filter((id) => id.length > 0))];
  const chunks: string[][] = [];
  for (let index = 0; index < unique.length; index += size) {
    chunks.push(unique.slice(index, index + size));
  }
  return chunks;
}

function seedDeclared(input: ListDocumentStatusInput): StructuredFields {
  const fields = emptyFieldsForType(input.documentType);
  if ("licence_number" in fields) fields.licence_number = input.licenceNumber ?? null;
  if ("issuing_authority" in fields) fields.issuing_authority = input.issuingAuthority ?? null;
  if ("expiry_date" in fields) fields.expiry_date = input.expiryDate ? String(input.expiryDate).slice(0, 10) : null;
  if ("vehicle_registration" in fields && input.vehiclePlate) fields.vehicle_registration = input.vehiclePlate;
  return fields;
}

function mergeDeclared(existing: StructuredFields | null | undefined, seeded: StructuredFields): StructuredFields {
  const fields = { ...(existing || {}) };
  for (const [key, value] of Object.entries(seeded)) {
    if (!fields[key] && value) fields[key] = value;
  }
  return fields;
}

export function fieldsFromIdentityCollapse(identityFields?: StructuredFields | null): FieldComparison[] | null {
  if (!identityFields) return null;
  return Object.entries(identityFields)
    .filter(([, value]) => Boolean(value))
    .map(([key, value]) => ({
      key,
      label: key,
      declared: value,
      extracted: value,
      confirmed: null,
      official: null,
      matchStatus: "not_checked" as const,
      operational: value,
    }));
}

export function resolveListDocumentFields(input: ListDocumentStatusInput): FieldComparison[] {
  if (!isStructuredDocumentType(input.documentType)) return [];
  const declared = mergeDeclared(input.declared, seedDeclared(input));
  return compareFieldLayers({
    documentType: input.documentType,
    declared,
    extracted: input.extracted || {},
    confirmed: input.confirmed || {},
    official: input.official || {},
    currentDocumentId: input.documentId ?? null,
    officialSourceDocumentId: input.officialSourceDocumentId ?? null,
    documentReplaced: Boolean(
      input.officialSourceDocumentId && input.documentId && input.officialSourceDocumentId !== input.documentId
    ),
  });
}

export function resolveListDocumentStatus(input: ListDocumentStatusInput): {
  fields: FieldComparison[];
  dimensions: DocumentStatusDimensions;
  extractedAt: string | null;
  adminConfirmed: boolean;
  classificationMismatch: boolean;
  classifiedAs: string | null;
} {
  const extracted = input.extracted || {};
  const fields = resolveListDocumentFields(input);
  const classificationMismatch = extracted._classification_mismatch === "true";
  const classifiedAs = typeof extracted._classified_as === "string" ? extracted._classified_as : null;
  const adminConfirmed = Boolean(input.confirmedAt) || hasAnyField(input.confirmed);
  const dimensions = resolveDocumentStatusDimensions({
    documentType: input.documentType,
    status: input.status,
    fileUrl: input.fileUrl,
    expiryDate: input.expiryDate,
    fields,
    extractedAt: input.extractedAt ?? null,
    classificationMismatch,
    classifiedAs,
    adminConfirmed,
    officialStatus: input.officialStatus ?? null,
    motDue: input.motDue ?? null,
  });
  return {
    fields,
    dimensions,
    extractedAt: input.extractedAt ?? null,
    adminConfirmed,
    classificationMismatch,
    classifiedAs,
  };
}
