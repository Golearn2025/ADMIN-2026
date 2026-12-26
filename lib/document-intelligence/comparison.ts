import { authorityMatchStatus, readableLicenceAuthority } from "./authority";
import { fieldsForDocumentType } from "./field-catalog";
import type { FieldComparison, FieldValue, MatchStatus, StructuredFields } from "./types";

export function normaliseComparable(value: FieldValue): string | null {
  if (!value) return null;
  return value.trim().replace(/\s+/g, " ").toUpperCase();
}

export function matchStatus(
  declared: FieldValue,
  extracted: FieldValue
): MatchStatus {
  const left = normaliseComparable(declared);
  const right = normaliseComparable(extracted);
  if (!right) return "not_checked";
  if (!left) return "mismatch";
  return left === right ? "match" : "mismatch";
}

export function humanAcceptedField(declared: FieldValue, confirmed: FieldValue): boolean {
  const saved = normaliseComparable(declared);
  const accepted = normaliseComparable(confirmed);
  return Boolean(saved && accepted && saved === accepted);
}

export function compareFieldLayers(input: {
  documentType: string;
  declared: StructuredFields;
  extracted: StructuredFields;
  confirmed: StructuredFields;
  official: StructuredFields;
}): FieldComparison[] {
  return fieldsForDocumentType(input.documentType).map((definition) => {
    const declared = input.declared[definition.key] ?? null;
    const extracted = input.extracted[definition.key] ?? null;
    const confirmed = input.confirmed[definition.key] ?? null;
    const comparableExtracted =
      definition.kind === "authority" ? readableLicenceAuthority(extracted) : extracted;
    const rawStatus =
      definition.kind === "authority"
        ? authorityMatchStatus(declared, extracted)
        : matchStatus(declared, extracted);
    return {
      key: definition.key,
      label: definition.label,
      declared,
      extracted: comparableExtracted,
      confirmed,
      official: input.official[definition.key] ?? null,
      matchStatus:
        rawStatus === "mismatch" && humanAcceptedField(declared, confirmed) ? "accepted" : rawStatus,
      section: definition.section,
    };
  });
}

export function pickReportingValue(
  confirmed: FieldValue,
  declared: FieldValue
): FieldValue {
  return confirmed || declared || null;
}
