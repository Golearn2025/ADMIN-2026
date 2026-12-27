import { classifyDocumentText, documentTypeMismatch, type DocumentClassification } from "./classify";
import { emptyFieldsForType, fieldsForDocumentType } from "./field-catalog";
import { normaliseComparable } from "./normalize";
import { parseDocumentText } from "./parsers";
import type { StructuredFields } from "./types";

export const TEMPLATE_VERSION = "2026-12-28.3b";
export const OCR_ENGINE_VERSION = "rapidocr-ppocrv6";

export const EXTRACTION_STATUSES = [
  "EXTRACTED",
  "NOT_PRESENT",
  "NOT_APPLICABLE",
  "MISSING_PAGE",
  "UNREADABLE",
  "AMBIGUOUS",
  "WRONG_DOCUMENT",
  "UNKNOWN_TEMPLATE",
  "NEEDS_REVIEW",
  "PROCESSING_ERROR",
] as const;

export type ExtractionStatus = (typeof EXTRACTION_STATUSES)[number];

export type FieldEvidence = {
  value: string | null;
  normalizedValue: string | null;
  sourcePage: number | null;
  sourceLabel: string | null;
  evidenceText: string | null;
  status: ExtractionStatus;
  templateVersion: string;
  ocrEngineVersion: string;
};

export type DocumentExtraction = {
  classification: DocumentClassification;
  mismatch: boolean;
  mismatchMessage: string | null;
  fields: StructuredFields;
  evidence: Record<string, FieldEvidence>;
  template: string | null;
  templateVersion: string;
  ocrEngineVersion: string;
};

const NOT_APPLICABLE: Record<string, string[]> = {
  "hertsmere-driver-certificate": [],
  "hertsmere-badge": ["issue_date", "forenames", "surname", "address"],
  "tfl-driver-badge": ["issue_date", "address", "forenames", "surname", "expiry_date"],
  "reigate-banstead-driver": ["forenames", "surname"],
  "surrey-heath-phv": ["vehicle_make", "vehicle_model", "vehicle_colour"],
  "surrey-heath-driver": ["forenames", "surname", "address"],
  "reigate-banstead-phv": ["vehicle_colour"],
  "reigate-banstead-driver": ["forenames", "surname"],
};

function sourceLabelFor(key: string) {
  const labels: Record<string, string> = {
    vehicle_registration: "Registration / VRM",
    keeper_name: "Registered keeper",
    keeper_address: "Registered keeper address",
    mot_test_number: "MOT test number",
    licence_number: "Licence number",
    expiry_date: "Expiry date",
    hire_and_reward: "Limitations as to use",
    full_name: "Name",
  };
  return labels[key] || key.replace(/_/g, " ");
}

function pageForEvidence(text: string, value: string | null) {
  if (!value) return null;
  const needle = value.toUpperCase();
  const pages = text.split(/---PAGE\s+(\d+)---/i);
  if (pages.length > 1) {
    for (let index = 1; index < pages.length; index += 2) {
      const page = Number(pages[index]);
      const body = pages[index + 1] || "";
      if (body.toUpperCase().includes(needle)) return page;
    }
  }
  return text.toUpperCase().includes(needle) ? 1 : null;
}

export function extractDocument(input: {
  slotType: string;
  text: string;
  pageCount?: number | null;
}): DocumentExtraction {
  const classification = classifyDocumentText(input.text);
  const mismatch = documentTypeMismatch(input.slotType, input.text);
  const template = classification.template;
  const fields = mismatch.mismatch
    ? emptyFieldsForType(input.slotType)
    : parseDocumentText(input.slotType, input.text);

  if (!mismatch.mismatch && classification.documentType === "grant_letter") {
    for (const key of Object.keys(fields)) fields[key] = null;
  }

  const evidence: Record<string, FieldEvidence> = {};
  for (const definition of fieldsForDocumentType(input.slotType)) {
    const value = fields[definition.key] ?? null;
    let status: ExtractionStatus = value ? "EXTRACTED" : "NOT_PRESENT";
    if (mismatch.mismatch) status = "WRONG_DOCUMENT";
    else if (classification.exception && classification.documentType === "unknown") status = "UNKNOWN_TEMPLATE";
    else if (!value && NOT_APPLICABLE[template || ""]?.includes(definition.key)) status = "NOT_APPLICABLE";
    else if (!value && input.slotType === "v5c_logbook" && (input.pageCount || 1) < 2) {
      if (definition.key.startsWith("keeper_") && !/registered keeper/i.test(input.text)) status = "MISSING_PAGE";
      if (
        ["vehicle_registration", "vehicle_make", "vehicle_model", "vehicle_colour", "first_registration_date"].includes(
          definition.key
        ) &&
        !/vehicle details|registration number/i.test(input.text)
      ) {
        status = "MISSING_PAGE";
      }
    } else if (!value && definition.key === "hire_and_reward") status = "NEEDS_REVIEW";
    else if (!value && classification.template?.includes("generic")) status = "UNKNOWN_TEMPLATE";

    evidence[definition.key] = {
      value,
      normalizedValue: normaliseComparable(value, definition.key),
      sourcePage: value ? pageForEvidence(input.text, value) : null,
      sourceLabel: sourceLabelFor(definition.key),
      evidenceText: value,
      status,
      templateVersion: TEMPLATE_VERSION,
      ocrEngineVersion: OCR_ENGINE_VERSION,
    };
  }

  return {
    classification,
    mismatch: mismatch.mismatch,
    mismatchMessage: mismatch.message,
    fields,
    evidence,
    template,
    templateVersion: TEMPLATE_VERSION,
    ocrEngineVersion: OCR_ENGINE_VERSION,
  };
}

export function confirmedContradiction(
  confirmed: StructuredFields,
  extracted: StructuredFields
): boolean {
  return Object.entries(extracted).some(([key, value]) => {
    if (!value || key.startsWith("_")) return false;
    const current = confirmed[key];
    if (!current) return false;
    return normaliseComparable(current, key) !== normaliseComparable(value, key);
  });
}
