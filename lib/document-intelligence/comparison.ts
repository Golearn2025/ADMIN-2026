import { authorityMatchStatus, readableLicenceAuthority } from "./authority";
import { fieldsForDocumentType } from "./field-catalog";
import { resolveFieldValue } from "./field-resolver";
import { looksUnreadable, normaliseComparable } from "./normalize";
import type { FieldComparison, FieldValue, MatchStatus, StructuredFields } from "./types";

export { normaliseComparable };

export function matchStatus(
  declared: FieldValue,
  extracted: FieldValue,
  key?: string
): MatchStatus {
  if (looksUnreadable(extracted)) return "not_checked";
  const left = normaliseComparable(declared, key);
  const right = normaliseComparable(extracted, key);
  if (!right) return "not_checked";
  if (!left) return "missing";
  return left === right ? "match" : "mismatch";
}

export function humanAcceptedField(declared: FieldValue, confirmed: FieldValue, key?: string): boolean {
  const saved = normaliseComparable(declared, key);
  const accepted = normaliseComparable(confirmed, key);
  return Boolean(saved && accepted && saved === accepted);
}

export function compareFieldLayers(input: {
  documentType: string;
  declared: StructuredFields;
  extracted: StructuredFields;
  confirmed: StructuredFields;
  official: StructuredFields;
  currentDocumentId?: string | null;
  officialSourceDocumentId?: string | null;
  officialVerificationExpired?: boolean;
  documentReplaced?: boolean;
  legitimateDifferenceKeys?: string[];
}): FieldComparison[] {
  const officialCurrent =
    !input.documentReplaced &&
    !input.officialVerificationExpired &&
    !(
      input.currentDocumentId &&
      input.officialSourceDocumentId &&
      input.currentDocumentId !== input.officialSourceDocumentId
    );

  return fieldsForDocumentType(input.documentType).map((definition) => {
    const declared = input.declared[definition.key] ?? null;
    const extracted = input.extracted[definition.key] ?? null;
    const confirmed = input.confirmed[definition.key] ?? null;
    const comparableExtracted =
      definition.kind === "authority" ? readableLicenceAuthority(extracted) : extracted;
    const rawStatus =
      definition.kind === "authority"
        ? authorityMatchStatus(declared, extracted)
        : matchStatus(declared, extracted, definition.key);
    const resolved = resolveFieldValue({
      key: definition.key,
      declared,
      extracted: comparableExtracted,
      confirmed,
      official: input.official[definition.key] ?? null,
      officialCurrent,
      legitimateDifference:
        input.legitimateDifferenceKeys?.includes(definition.key) ||
        (rawStatus === "mismatch" && humanAcceptedField(declared, confirmed, definition.key)),
    });
    return {
      key: definition.key,
      label: definition.label,
      declared,
      extracted: comparableExtracted,
      confirmed,
      official: input.official[definition.key] ?? null,
      matchStatus:
        rawStatus === "mismatch" && humanAcceptedField(declared, confirmed, definition.key) ? "accepted" : rawStatus,
      section: definition.section,
      operational: resolved.operational,
      operationalSource: resolved.operationalSource,
      proposal: resolved.proposal,
      verified: resolved.verified,
      confirmedByAdmin: resolved.confirmedByAdmin,
      conflict: resolved.conflict,
      staleOfficial: resolved.staleOfficial,
      missing: resolved.missing,
      reviewRequired: resolved.reviewRequired,
      legitimateDifference: resolved.legitimateDifference,
    };
  });
}

export function pickReportingValue(
  confirmed: FieldValue,
  declared: FieldValue,
  official?: FieldValue
): FieldValue {
  return official || confirmed || declared || null;
}
