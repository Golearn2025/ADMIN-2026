import { normalizeLicenceAuthority } from "./authority";
import type { FieldComparison, FieldValue, StructuredFields } from "./types";

const PCO_SPLIT_NAME_KEYS = new Set(["forenames", "surname"]);

function hasText(value: FieldValue | undefined) {
  return Boolean(value && String(value).trim());
}

function firstText(...values: Array<FieldValue | undefined>) {
  for (const value of values) {
    if (hasText(value)) return String(value).trim();
  }
  return null;
}

export function pcoSplitNameFieldsHaveValues(input: {
  declared?: StructuredFields | null;
  extracted?: StructuredFields | null;
  confirmed?: StructuredFields | null;
  official?: StructuredFields | null;
}) {
  return ["forenames", "surname"].some((key) =>
    hasText(input.confirmed?.[key]) ||
    hasText(input.declared?.[key]) ||
    hasText(input.extracted?.[key]) ||
    hasText(input.official?.[key])
  );
}

export function pcoUsesFullNameLayout(input: {
  declared?: StructuredFields | null;
  extracted?: StructuredFields | null;
  confirmed?: StructuredFields | null;
  official?: StructuredFields | null;
}) {
  if (pcoSplitNameFieldsHaveValues(input)) return false;
  const authority = firstText(
    input.confirmed?.issuing_authority,
    input.declared?.issuing_authority,
    input.extracted?.issuing_authority,
    input.official?.issuing_authority
  );
  if (normalizeLicenceAuthority(authority) === "TfL") return true;
  return Boolean(
    firstText(
      input.confirmed?.full_name,
      input.declared?.full_name,
      input.extracted?.full_name,
      input.official?.full_name
    )
  );
}

export function shouldHidePcoSplitNameField(
  documentType: string,
  key: string,
  layers: {
    declared?: StructuredFields | null;
    extracted?: StructuredFields | null;
    confirmed?: StructuredFields | null;
    official?: StructuredFields | null;
  }
) {
  return documentType === "pco_licence" && PCO_SPLIT_NAME_KEYS.has(key) && pcoUsesFullNameLayout(layers);
}

export function reviewVisibleFields(fields: FieldComparison[]) {
  return fields.filter((field) => !field.hiddenFromReview);
}

export function pcoDisplayName(input: {
  fullName?: FieldValue;
  forenames?: FieldValue;
  surname?: FieldValue;
}) {
  return (
    firstText(input.fullName) ||
    [firstText(input.forenames), firstText(input.surname)].filter(Boolean).join(" ") ||
    null
  );
}
