import type { ShadowDocumentResult } from "./shadow/types";

export const EMPTY_OCR_CLASSES = [
  "optional_supporting_document",
  "unsupported_document_structure",
  "no_relevant_extractable_fields",
  "missing_required_information",
  "unreadable_document",
  "incorrect_document_type",
  "processing_failure",
  "missing_page",
  "other_documented_reason",
] as const;

export type EmptyOcrClass = (typeof EMPTY_OCR_CLASSES)[number];

export type EmptyOcrKind =
  | "genuine_document_problem"
  | "ocr_implementation_limitation"
  | "accepted_photocard_alternative"
  | "optional_not_mandatory"
  | "needs_review_not_auto_replacement"
  | "documented";

export type EmptyOcrClassification = {
  documentId: string;
  documentType: string;
  classification: EmptyOcrClass;
  kind: EmptyOcrKind;
  extractionStatus: string;
  actualDocumentType: string | null;
  requestReplacement: false;
  convertOptionalToMandatory: false;
};

const OPTIONAL_TYPES = new Set(["electronic_counterpart", "hire_agreement"]);

function filledCount(fields: Record<string, string | null> | null | undefined) {
  return Object.entries(fields ?? {}).filter(([key, value]) => !key.startsWith("_") && Boolean(value)).length;
}

export function isEmptyShadowExtraction(result: Pick<ShadowDocumentResult, "extractedFields">) {
  return filledCount(result.extractedFields) === 0;
}

export function classifyEmptyShadowResult(result: ShadowDocumentResult): EmptyOcrClassification {
  const expected = result.expectedDocumentType;
  const actual = result.actualDocumentType;
  const status = String(result.extractionStatus || "").toUpperCase();
  const categories = new Set((result.exceptions ?? []).map((item) => item.category));
  const text = String(result.ocrText || "").trim();
  const pagesProcessed = result.pagesProcessed || 0;

  const base = {
    documentId: result.documentId,
    documentType: expected,
    extractionStatus: result.extractionStatus,
    actualDocumentType: actual,
    requestReplacement: false as const,
    convertOptionalToMandatory: false as const,
  };

  if (result.error || status === "PROCESSING_ERROR") {
    return { ...base, classification: "processing_failure", kind: "ocr_implementation_limitation" };
  }
  if (pagesProcessed === 0 && !text) {
    if (categories.has("unreadable_document") || status === "UNREADABLE") {
      return { ...base, classification: "unreadable_document", kind: "genuine_document_problem" };
    }
    return { ...base, classification: "processing_failure", kind: "ocr_implementation_limitation" };
  }
  if (expected === "electronic_counterpart" && actual === "driving_licence") {
    return { ...base, classification: "optional_supporting_document", kind: "accepted_photocard_alternative" };
  }
  if (
    status === "WRONG_DOCUMENT" ||
    categories.has("wrong_document") ||
    (actual && actual !== "unknown" && actual !== expected)
  ) {
    return { ...base, classification: "incorrect_document_type", kind: "genuine_document_problem" };
  }
  if (status === "UNREADABLE" || categories.has("unreadable_document") || !text) {
    return { ...base, classification: "unreadable_document", kind: "genuine_document_problem" };
  }
  if (categories.has("missing_page")) {
    return { ...base, classification: "missing_page", kind: "genuine_document_problem" };
  }
  if (OPTIONAL_TYPES.has(expected)) {
    if (status === "UNKNOWN_TEMPLATE" || result.template === "unknown" || !result.template) {
      return { ...base, classification: "unsupported_document_structure", kind: "ocr_implementation_limitation" };
    }
    if (status === "EXTRACTED") {
      return { ...base, classification: "no_relevant_extractable_fields", kind: "ocr_implementation_limitation" };
    }
    return { ...base, classification: "optional_supporting_document", kind: "optional_not_mandatory" };
  }
  if (status === "UNKNOWN_TEMPLATE" || result.template === "unknown" || !result.template) {
    return { ...base, classification: "unsupported_document_structure", kind: "ocr_implementation_limitation" };
  }
  if (status === "EXTRACTED") {
    return { ...base, classification: "no_relevant_extractable_fields", kind: "ocr_implementation_limitation" };
  }
  if (categories.has("missing_required_information") || status === "NEEDS_REVIEW") {
    return { ...base, classification: "missing_required_information", kind: "needs_review_not_auto_replacement" };
  }
  return { ...base, classification: "other_documented_reason", kind: "documented" };
}

export function classifyEmptyShadowResults(results: ShadowDocumentResult[]) {
  const rows = results.filter(isEmptyShadowExtraction).map(classifyEmptyShadowResult);
  const byClass = Object.fromEntries(EMPTY_OCR_CLASSES.map((key) => [key, 0])) as Record<EmptyOcrClass, number>;
  const byType: Record<string, Record<string, number>> = {};
  const byKind: Record<string, number> = {};
  for (const row of rows) {
    byClass[row.classification] += 1;
    byKind[row.kind] = (byKind[row.kind] ?? 0) + 1;
    byType[row.documentType] ??= {};
    byType[row.documentType][row.classification] = (byType[row.documentType][row.classification] ?? 0) + 1;
  }
  return {
    emptyCount: rows.length,
    byClass,
    byKind,
    byType,
    rows,
    rescanned: false,
    replacementRequested: false,
  };
}
