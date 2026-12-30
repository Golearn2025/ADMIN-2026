import { authorityMatchStatus, readableLicenceAuthority } from "./authority";
import { fieldsForDocumentType } from "./field-catalog";
import { fieldReviewState } from "./field-review-state";
import { resolveFieldValue } from "./field-resolver";
import { looksUnreadable, normaliseComparable } from "./normalize";
import { shouldHidePcoSplitNameField } from "./pco-name-fields";
import type { FieldComparison, FieldValue, MatchStatus, StructuredFields } from "./types";

const PHV_AUTHORITY_OPTIONAL = new Set(["vehicle_colour", "passenger_capacity", "grant_date", "restrictions"]);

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
  ocrConfidence?: number | null;
  evidencePages?: Record<string, number | null>;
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
    const comparison: FieldComparison = {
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
      evidencePage: input.evidencePages?.[definition.key] ?? null,
      ocrConfidence: input.ocrConfidence ?? null,
    };
    const hidePcoSplitName = shouldHidePcoSplitNameField(input.documentType, definition.key, input);
    const notApplicable =
      hidePcoSplitName ||
      (input.documentType === "phv_licence" &&
        PHV_AUTHORITY_OPTIONAL.has(definition.key) &&
        !comparison.operational &&
        !comparison.proposal &&
        !comparison.declared &&
        !comparison.confirmed &&
        !comparison.extracted);
    comparison.notApplicable = notApplicable;
    comparison.hiddenFromReview = hidePcoSplitName;
    comparison.mismatchReason =
      comparison.matchStatus === "mismatch"
        ? "Declared and OCR values differ"
        : comparison.conflict
          ? "Current evidence layers conflict"
          : comparison.staleOfficial
            ? "Official verification belongs to a previous document"
            : null;
    comparison.reviewState = fieldReviewState(comparison, { notApplicable });
    if (
      definition.key === "hire_and_reward" &&
      !comparison.confirmedByAdmin &&
      !comparison.verified &&
      (!comparison.extracted || comparison.extracted === "uncertain")
    ) {
      comparison.reviewState = "NEEDS_REVIEW";
      comparison.reviewRequired = true;
    }
    return comparison;
  });
}

export function pickReportingValue(
  confirmed: FieldValue,
  declared: FieldValue,
  official?: FieldValue
): FieldValue {
  return official || confirmed || declared || null;
}
