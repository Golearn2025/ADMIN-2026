import { extractDocument } from "../extraction";
import { extraDocumentLooksWrong, parseShadowExtraFields } from "./extras";
import { SHADOW_EXTRA_TYPES } from "./types";
import { compareShadowFields } from "./compare";
import { buildShadowExceptions, extractionStatusFor } from "./exceptions";
import type { ShadowDocumentResult } from "./types";

export function reextractShadowRow(row: ShadowDocumentResult): ShadowDocumentResult {
  if (!row.ocrText) return row;
  const extraction = extractDocument({
    slotType: row.expectedDocumentType,
    text: row.ocrText,
    pageCount: row.pageCount,
  });
  const extraFields = (SHADOW_EXTRA_TYPES as readonly string[]).includes(row.expectedDocumentType)
    ? parseShadowExtraFields(row.expectedDocumentType, row.ocrText)
    : null;
  const fields = extraFields || extraction.fields;
  const wrongExtra = extraFields ? extraDocumentLooksWrong(row.expectedDocumentType, row.ocrText) : null;
  const diffs = compareShadowFields({
    documentType: row.expectedDocumentType,
    previous: row.previousOcrFields,
    next: fields,
    confirmed: row.confirmedFields,
    declared: row.declaredFields,
  });
  const ocr = {
    providerId: row.ocrEngineVersion || "rapidocr-ppocrv6",
    text: row.ocrText,
    confidence: null,
    skipped: false,
    reason: row.error,
    pageCount: row.pageCount ?? undefined,
    pages: row.pages,
  };
  const exceptions = buildShadowExceptions({
    slotType: row.expectedDocumentType,
    ocr,
    extraction: extraFields
      ? {
          ...extraction,
          fields,
          mismatch: Boolean(wrongExtra),
          mismatchMessage: wrongExtra ? `This file looks like ${wrongExtra}, not ${row.expectedDocumentType}.` : null,
        }
      : extraction,
    diffs,
    adminConfirmed: row.adminConfirmed,
  });
  return {
    ...row,
    actualDocumentType: extraction.classification.documentType,
    issuingAuthority: extraction.classification.authority || fields.issuing_authority || null,
    insuranceProvider: fields.insurance_provider || fields.insurer || null,
    template: extraction.template,
    templateVersion: extraction.templateVersion,
    extractedFields: fields,
    fieldEvidence: extraction.evidence,
    extractionStatus: extractionStatusFor(exceptions, ocr),
    fieldDiffs: diffs,
    exceptions,
    processedAt: new Date().toISOString(),
  };
}
