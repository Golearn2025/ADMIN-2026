import { fieldsForDocumentType } from "./field-catalog";
import { normaliseComparable } from "./normalize";
import type { DataLayer, FieldValue, StructuredFields } from "./types";

export type OperationalSource = DataLayer | "legacy_column" | null;

export type ResolvedField = {
  key: string;
  declared: FieldValue;
  extracted: FieldValue;
  confirmed: FieldValue;
  official: FieldValue;
  operational: FieldValue;
  operationalSource: OperationalSource;
  proposal: FieldValue;
  verified: boolean;
  confirmedByAdmin: boolean;
  conflict: boolean;
  staleOfficial: boolean;
  missing: boolean;
  reviewRequired: boolean;
  legitimateDifference: boolean;
};

export type FieldResolutionContext = {
  documentType: string;
  currentDocumentId?: string | null;
  officialSourceDocumentId?: string | null;
  officialVerificationExpired?: boolean;
  documentReplaced?: boolean;
  legitimateDifferenceKeys?: string[];
  legacyColumns?: StructuredFields;
};

function present(value: FieldValue | undefined): FieldValue {
  if (value == null) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed : null;
}

function sameValue(left: FieldValue, right: FieldValue, key: string): boolean {
  const a = normaliseComparable(left, key);
  const b = normaliseComparable(right, key);
  return Boolean(a && b && a === b);
}

export function isOfficialEvidenceCurrent(input: {
  currentDocumentId?: string | null;
  officialSourceDocumentId?: string | null;
  officialVerificationExpired?: boolean;
  documentReplaced?: boolean;
}): boolean {
  if (input.documentReplaced) return false;
  if (input.officialVerificationExpired) return false;
  if (
    input.currentDocumentId &&
    input.officialSourceDocumentId &&
    input.currentDocumentId !== input.officialSourceDocumentId
  ) {
    return false;
  }
  return true;
}

export function resolveFieldValue(input: {
  key: string;
  declared?: FieldValue;
  extracted?: FieldValue;
  confirmed?: FieldValue;
  official?: FieldValue;
  legacy?: FieldValue;
  officialCurrent: boolean;
  legitimateDifference?: boolean;
}): ResolvedField {
  const declared = present(input.declared ?? null);
  const extracted = present(input.extracted ?? null);
  const confirmed = present(input.confirmed ?? null);
  const officialRaw = present(input.official ?? null);
  const staleOfficial = Boolean(officialRaw) && !input.officialCurrent;
  const official = staleOfficial ? null : officialRaw;
  const legacy = present(input.legacy ?? null);

  let operational: FieldValue = null;
  let operationalSource: OperationalSource = null;
  if (official) {
    operational = official;
    operationalSource = "officially_verified";
  } else if (confirmed) {
    operational = confirmed;
    operationalSource = "admin_confirmed";
  } else if (declared) {
    operational = declared;
    operationalSource = "declared";
  } else if (legacy) {
    operational = legacy;
    operationalSource = "legacy_column";
  }

  const proposal = extracted;
  const conflictPairs: Array<[FieldValue, FieldValue]> = [
    [declared, extracted],
    [confirmed, extracted],
    [confirmed, declared],
    [official, confirmed],
    [official, declared],
  ];
  const conflict = conflictPairs.some(
    ([left, right]) => left && right && !sameValue(left, right, input.key)
  );
  const legitimateDifference = Boolean(input.legitimateDifference);
  const missing = !operational && !proposal;
  const reviewRequired =
    (!legitimateDifference && conflict) ||
    staleOfficial ||
    (!operational && Boolean(proposal));

  return {
    key: input.key,
    declared,
    extracted,
    confirmed,
    official: officialRaw,
    operational,
    operationalSource,
    proposal,
    verified: Boolean(official) && operationalSource === "officially_verified",
    confirmedByAdmin: Boolean(confirmed),
    conflict,
    staleOfficial,
    missing,
    reviewRequired,
    legitimateDifference,
  };
}

export function resolveDocumentFields(
  layers: {
    declared?: StructuredFields | null;
    extracted?: StructuredFields | null;
    confirmed?: StructuredFields | null;
    official?: StructuredFields | null;
  },
  context: FieldResolutionContext
): ResolvedField[] {
  const officialCurrent = isOfficialEvidenceCurrent(context);
  const keys = fieldsForDocumentType(context.documentType).map((field) => field.key);
  const extraKeys = new Set<string>([
    ...Object.keys(layers.declared ?? {}),
    ...Object.keys(layers.extracted ?? {}),
    ...Object.keys(layers.confirmed ?? {}),
    ...Object.keys(layers.official ?? {}),
  ]);
  for (const key of extraKeys) {
    if (!keys.includes(key) && !key.startsWith("_")) keys.push(key);
  }

  return keys.map((key) =>
    resolveFieldValue({
      key,
      declared: layers.declared?.[key] ?? null,
      extracted: layers.extracted?.[key] ?? null,
      confirmed: layers.confirmed?.[key] ?? null,
      official: layers.official?.[key] ?? null,
      legacy: context.legacyColumns?.[key] ?? null,
      officialCurrent,
      legitimateDifference: context.legitimateDifferenceKeys?.includes(key),
    })
  );
}

export function resolvedOperationalMap(fields: ResolvedField[]): StructuredFields {
  return Object.fromEntries(fields.map((field) => [field.key, field.operational]));
}

export function resolvedProposalMap(fields: ResolvedField[]): StructuredFields {
  return Object.fromEntries(fields.map((field) => [field.key, field.proposal]));
}

export function operationalFieldValue(
  fields: Array<{ key: string; operational?: FieldValue; confirmed?: FieldValue; declared?: FieldValue }>,
  key: string
): FieldValue {
  const field = fields.find((item) => item.key === key);
  return field?.operational ?? field?.confirmed ?? field?.declared ?? null;
}

export function resolveOperationalFields(
  layers: {
    declared?: StructuredFields | null;
    extracted?: StructuredFields | null;
    confirmed?: StructuredFields | null;
    official?: StructuredFields | null;
  },
  context: FieldResolutionContext
): StructuredFields {
  return resolvedOperationalMap(resolveDocumentFields(layers, context));
}

export function displayFieldDraft(field: {
  operational?: FieldValue;
  confirmed?: FieldValue;
  declared?: FieldValue;
  proposal?: FieldValue;
  extracted?: FieldValue;
}): string {
  return field.operational || field.confirmed || field.declared || field.proposal || field.extracted || "";
}
