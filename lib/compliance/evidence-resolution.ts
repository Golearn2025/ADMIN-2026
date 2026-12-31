import { normalizeLicenceAuthority, readableLicenceAuthority } from "@/lib/document-intelligence/authority";

const NAMED_AUTHORITIES = new Set([
  "TfL",
  "Hertsmere",
  "Castle Point",
  "Surrey Heath",
  "Reigate and Banstead",
  "Other",
]);

const LEGAL_DOCUMENT_TYPES = new Set([
  "driving_licence",
  "pco_licence",
  "phv_licence",
  "insurance_certificate",
  "mot_certificate",
  "v5c_logbook",
  "bank_statement",
]);

const CLASSIFICATION_ALIASES: Record<string, string[]> = {
  insurance_certificate: ["insurance_schedule"],
};

export type AuthorityEvidence = {
  ocr?: string | null;
  table?: string | null;
  declared?: string | null;
  confirmed?: string | null;
};

export type ResolvedAuthority = {
  value: string | null;
  display: string | null;
  conflict: boolean;
  sources: string[];
};

export function namedAuthority(value: string | null | undefined): string | null {
  const bucket = normalizeLicenceAuthority(value);
  if (!NAMED_AUTHORITIES.has(bucket)) return null;
  if (bucket === "Other") return readableLicenceAuthority(value);
  return bucket;
}

export type LayeredEvidence = {
  official?: string | null;
  confirmed?: string | null;
  declared?: string | null;
  table?: string | null;
  ocr?: string | null;
};

function presentValue(value: string | null | undefined): string | null {
  const text = String(value || "").trim();
  return text ? text : null;
}

export function resolveOperationalField(input: LayeredEvidence): {
  value: string | null;
  source: "official" | "confirmed" | "declared" | "table" | "ocr" | null;
} {
  const ranked: Array<["official" | "confirmed" | "declared" | "table" | "ocr", string | null]> = [
    ["official", presentValue(input.official)],
    ["confirmed", presentValue(input.confirmed)],
    ["declared", presentValue(input.declared)],
    ["table", presentValue(input.table)],
    ["ocr", presentValue(input.ocr)],
  ];
  const match = ranked.find((entry) => entry[1]);
  return { value: match?.[1] || null, source: match?.[0] || null };
}

export function resolveDocumentAuthority(input: AuthorityEvidence & { official?: string | null }): ResolvedAuthority {
  const ranked: Array<[string, string | null]> = [
    ["official", namedAuthority(input.official)],
    ["confirmed", namedAuthority(input.confirmed)],
    ["declared", namedAuthority(input.declared)],
    ["table", namedAuthority(input.table)],
    ["ocr", namedAuthority(input.ocr)],
  ];
  const named = ranked.filter((entry): entry is [string, string] => Boolean(entry[1]));
  const unique = [...new Set(named.map((entry) => entry[1]))];
  const preferred = named[0]?.[1] || null;
  return {
    value: preferred,
    display: preferred,
    conflict: unique.length > 1,
    sources: named.map((entry) => entry[0]),
  };
}

export function firstPresentDate(...values: Array<string | null | undefined>): string | null {
  for (const value of values) {
    const day = String(value || "").slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) return day;
  }
  return null;
}

export function resolveOperationalDate(input: LayeredEvidence): string | null {
  return firstPresentDate(
    resolveOperationalField({ official: input.official }).value,
    resolveOperationalField({ confirmed: input.confirmed }).value,
    resolveOperationalField({ declared: input.declared }).value,
    resolveOperationalField({ table: input.table }).value,
    resolveOperationalField({ ocr: input.ocr }).value
  );
}

export function isLegalDocumentType(documentType: string): boolean {
  return LEGAL_DOCUMENT_TYPES.has(documentType);
}

export function classificationNeedsReview(input: {
  documentType: string;
  classifiedAs?: string | null;
  classificationMismatch?: boolean;
  extractionStatus?: string | null;
}): boolean {
  if (!isLegalDocumentType(input.documentType)) return false;
  const classified = String(input.classifiedAs || "").trim();
  const extraction = String(input.extractionStatus || "").trim().toUpperCase();
  if (extraction === "WRONG_DOCUMENT") return true;
  if (!classified || classified === "unknown") return Boolean(input.classificationMismatch);
  if (classified === input.documentType) return Boolean(input.classificationMismatch);
  if ((CLASSIFICATION_ALIASES[input.documentType] || []).includes(classified)) return false;
  return true;
}

export function classificationContradictsDocument(input: {
  documentType: string;
  classifiedAs?: string | null;
  classificationMismatch?: boolean;
  extractionStatus?: string | null;
}): boolean {
  if (!isLegalDocumentType(input.documentType)) return false;
  return String(input.extractionStatus || "").trim().toUpperCase() === "WRONG_DOCUMENT";
}
