import type { FieldComparison } from "./types";

export const FIELD_REVIEW_STATES = [
  "MATCH",
  "MISMATCH",
  "MISSING",
  "UNCONFIRMED",
  "CONFIRMED",
  "OFFICIALLY_VERIFIED",
  "NOT_APPLICABLE",
  "NEEDS_REVIEW",
] as const;

export type FieldReviewState = (typeof FIELD_REVIEW_STATES)[number];

export function fieldReviewState(
  field: FieldComparison,
  options?: { notApplicable?: boolean }
): FieldReviewState {
  if (options?.notApplicable) return "NOT_APPLICABLE";
  if (field.verified) return "OFFICIALLY_VERIFIED";
  if (field.confirmedByAdmin && field.confirmed) return "CONFIRMED";
  if (field.matchStatus === "mismatch") return "MISMATCH";
  if (field.staleOfficial || field.conflict || field.reviewRequired) return "NEEDS_REVIEW";
  if (!field.operational && !field.proposal) return "MISSING";
  if (field.operational && field.proposal && field.matchStatus === "match") return "MATCH";
  if (field.operational && !field.confirmedByAdmin) return "UNCONFIRMED";
  if (field.proposal && !field.operational) return "NEEDS_REVIEW";
  return field.missing ? "MISSING" : "UNCONFIRMED";
}

export function sourceLabel(source: FieldComparison["operationalSource"]) {
  if (source === "officially_verified") return "Officially verified";
  if (source === "admin_confirmed") return "Administrator confirmed";
  if (source === "declared") return "Driver declared";
  if (source === "legacy_column") return "Legacy column";
  if (source === "ocr_extracted") return "OCR proposal";
  return "No operational value";
}
