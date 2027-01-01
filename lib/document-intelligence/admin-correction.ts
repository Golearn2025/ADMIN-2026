import { emptyFieldsForType, fieldsForDocumentType } from "./field-catalog";
import { resolveOperationalFields } from "./field-resolver";
import type { FieldValue, StructuredFields } from "./types";
import { parseStructuredFields } from "./validation";

export type AdminCorrectionLayers = {
  declared: StructuredFields;
  extracted: StructuredFields;
  confirmed: StructuredFields;
  official: StructuredFields;
};

export type AdminCorrectionResult = {
  declared: StructuredFields;
  extracted: StructuredFields;
  confirmed: StructuredFields;
  official: StructuredFields;
  operational: StructuredFields;
  changedKeys: string[];
};

function cloneFields(documentType: string, fields?: StructuredFields | null): StructuredFields {
  return { ...emptyFieldsForType(documentType), ...(fields ?? {}) };
}

export function mergeAdminCorrectionFields(input: {
  documentType: string;
  layers: AdminCorrectionLayers;
  incoming: unknown;
  partial?: boolean;
  /** Confirm only the fields sent. Other declared values stay declared. */
  onlyIncoming?: boolean;
}): AdminCorrectionResult {
  const declared = cloneFields(input.documentType, input.layers.declared);
  const extracted = cloneFields(input.documentType, input.layers.extracted);
  const previousConfirmed = cloneFields(input.documentType, input.layers.confirmed);
  const official = cloneFields(input.documentType, input.layers.official);

  const baseline = Object.fromEntries(
    fieldsForDocumentType(input.documentType).map((field) => {
      const confirmed = previousConfirmed[field.key];
      const declaredValue = declared[field.key];
      return [field.key, confirmed || declaredValue || null];
    })
  ) as StructuredFields;

  let nextConfirmed = { ...baseline };
  if (input.partial) {
    if (!input.incoming || typeof input.incoming !== "object" || Array.isArray(input.incoming)) {
      throw new Error("fields must be an object");
    }
    const source = input.incoming as Record<string, unknown>;
    const overlay: StructuredFields = { ...baseline };
    for (const definition of fieldsForDocumentType(input.documentType)) {
      if (definition.key in source) overlay[definition.key] = source[definition.key] as FieldValue;
    }
    if (input.onlyIncoming) {
      const sent = Object.fromEntries(Object.entries(source).map(([key, value]) => [key, value]));
      const parsed = parseStructuredFields(input.documentType, sent);
      if (!parsed.ok) throw new Error(parsed.error);
      nextConfirmed = Object.fromEntries(
        fieldsForDocumentType(input.documentType).map((field) => [
          field.key,
          field.key in source ? parsed.fields[field.key] : previousConfirmed[field.key] ?? null,
        ])
      );
    } else {
      const parsed = parseStructuredFields(input.documentType, overlay);
      if (!parsed.ok) throw new Error(parsed.error);
      nextConfirmed = parsed.fields;
    }
  } else {
    const parsed = parseStructuredFields(input.documentType, input.incoming);
    if (!parsed.ok) throw new Error(parsed.error);
    nextConfirmed = parsed.fields;
  }

  const changedKeys = fieldsForDocumentType(input.documentType)
    .map((field) => field.key)
    .filter((key) => (previousConfirmed[key] ?? baseline[key] ?? null) !== (nextConfirmed[key] ?? null));

  return {
    declared,
    extracted,
    confirmed: nextConfirmed,
    official,
    operational: resolveOperationalFields(
      {
        declared,
        extracted,
        confirmed: nextConfirmed,
        official,
      },
      { documentType: input.documentType }
    ),
    changedKeys,
  };
}

export function compatibilityProjection(documentType: string, operational: StructuredFields) {
  const fields = emptyFieldsForType(documentType);
  return {
    licence_number: "licence_number" in fields ? operational.licence_number ?? null : null,
    issuing_authority: "issuing_authority" in fields ? operational.issuing_authority ?? null : null,
    expiry_date: "expiry_date" in fields ? operational.expiry_date ?? null : null,
    holder_name: operational.holder_name ?? null,
    operating_address: operational.operating_address ?? null,
    issue_date: operational.issue_date ?? null,
  };
}
