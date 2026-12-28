import type {
  CorrectionReason,
  CorrectionRecord,
  ShadowDocumentResult,
  ShadowReviewAction,
  ShadowReviewDecision,
} from "./types";

const LAYOUT_KEYWORDS =
  /\b(licence|license|council|transport|insurance|certificate|keeper|badge|hire|vehicle|driver|mot|policy|dvla|tfl|private|phv|pco|v5c|counterpart|schedule|permission)\b/gi;

export function layoutSignature(text: string | null | undefined) {
  const matches = String(text || "").toLowerCase().match(LAYOUT_KEYWORDS) || [];
  const unique = [...new Set(matches.map((item) => item.toLowerCase()))].sort();
  return unique.slice(0, 12).join("|") || "unclassified-unknown";
}

export function buildCorrectionRecord(input: {
  row: ShadowDocumentResult;
  decision: ShadowReviewDecision;
}): CorrectionRecord {
  const fieldName = input.decision.fieldKey;
  const evidence = fieldName ? input.row.fieldEvidence[fieldName] : null;
  return {
    documentId: input.row.documentId,
    documentType: input.row.expectedDocumentType,
    template: input.row.template,
    templateVersion: input.row.templateVersion,
    authorityOrProvider: input.row.issuingAuthority || input.row.insuranceProvider,
    fieldName,
    originalExtractedValue: fieldName ? input.row.extractedFields[fieldName] || null : null,
    correctedValue: input.decision.value,
    correctionReason: input.decision.correctionReason || defaultReason(input.decision.action),
    sourcePage: evidence?.sourcePage ?? null,
    fieldEvidence: evidence?.evidenceText ?? null,
    ocrEngineVersion: input.row.ocrEngineVersion,
    fileFingerprint: input.row.fileFingerprint,
    reviewedAt: input.decision.decidedAt,
    administratorDecision: input.decision.action,
  };
}

function defaultReason(action: ShadowReviewAction): CorrectionReason | null {
  if (action === "confirm_legitimate_difference") return "LEGITIMATE_DIFFERENCE";
  if (action === "request_replacement") return "DOCUMENT_REPLACED";
  if (action === "request_missing_page" || action === "request_supporting_document") return "MISSING_INFORMATION";
  return null;
}

export type RecurringErrorGroup = {
  key: string;
  documentType: string;
  template: string | null;
  fieldName: string | null;
  authorityOrProvider: string | null;
  correctionReason: CorrectionReason | null;
  errorPattern: string;
  correctionCount: number;
  affectedDocuments: number;
  exampleDocumentIds: string[];
  suggestedParserImprovement: string;
};

export function groupCorrectionFeedback(
  corrections: CorrectionRecord[],
  results: ShadowDocumentResult[]
): RecurringErrorGroup[] {
  const groups = new Map<string, RecurringErrorGroup>();
  for (const item of corrections) {
    const key = [
      item.documentType,
      item.template || "unknown",
      item.fieldName || "document",
      item.authorityOrProvider || "unknown",
      item.correctionReason || "OTHER",
    ].join("|");
    const current = groups.get(key) || {
      key,
      documentType: item.documentType,
      template: item.template,
      fieldName: item.fieldName,
      authorityOrProvider: item.authorityOrProvider,
      correctionReason: item.correctionReason,
      errorPattern: item.correctionReason || item.administratorDecision,
      correctionCount: 0,
      affectedDocuments: 0,
      exampleDocumentIds: [],
      suggestedParserImprovement: suggestParserImprovement(item),
    };
    current.correctionCount += 1;
    if (current.exampleDocumentIds.length < 5 && !current.exampleDocumentIds.includes(item.documentId)) {
      current.exampleDocumentIds.push(item.documentId);
    }
    groups.set(key, current);
  }

  for (const group of groups.values()) {
    group.affectedDocuments = results.filter((row) => documentMatchesGroup(row, group)).length;
  }
  return [...groups.values()].sort((left, right) => right.affectedDocuments - left.affectedDocuments);
}

export function groupOpenExtractionProblems(results: ShadowDocumentResult[]): RecurringErrorGroup[] {
  const groups = new Map<string, RecurringErrorGroup>();
  for (const row of results) {
    for (const exception of row.exceptions) {
      if (!exception.fieldKey && exception.category !== "unknown_template") continue;
      const key = [
        row.expectedDocumentType,
        row.template || "unknown",
        exception.fieldKey || exception.category,
        row.issuingAuthority || row.insuranceProvider || "unknown",
        exception.category,
      ].join("|");
      const current = groups.get(key) || {
        key,
        documentType: row.expectedDocumentType,
        template: row.template,
        fieldName: exception.fieldKey,
        authorityOrProvider: row.issuingAuthority || row.insuranceProvider,
        correctionReason: null,
        errorPattern: exception.category,
        correctionCount: 0,
        affectedDocuments: 0,
        exampleDocumentIds: [],
        suggestedParserImprovement: `Review the ${row.template || "unknown"} parser for ${exception.fieldKey || exception.category} before changing global extraction rules.`,
      };
      current.affectedDocuments += 1;
      if (current.exampleDocumentIds.length < 5) current.exampleDocumentIds.push(row.documentId);
      groups.set(key, current);
    }
  }
  return [...groups.values()]
    .filter((group) => group.affectedDocuments >= 2)
    .sort((left, right) => right.affectedDocuments - left.affectedDocuments);
}

function documentMatchesGroup(row: ShadowDocumentResult, group: RecurringErrorGroup) {
  if (row.expectedDocumentType !== group.documentType) return false;
  if ((row.template || "unknown") !== (group.template || "unknown")) return false;
  if (group.fieldName && !row.exceptions.some((item) => item.fieldKey === group.fieldName)) return false;
  return true;
}

function suggestParserImprovement(item: CorrectionRecord) {
  if (item.correctionReason === "WRONG_FIELD_MAPPING") {
    return `Check whether ${item.template || item.documentType} maps ${item.fieldName || "this field"} to the wrong label. Propose a parser change; do not copy the corrected value onto other documents.`;
  }
  if (item.correctionReason === "OCR_CHARACTER_ERROR") {
    return `Collect similar OCR character errors for ${item.fieldName || "this field"} and test a normalisation rule before versioning the template.`;
  }
  if (item.correctionReason === "TEMPLATE_ERROR") {
    return `Validate the ${item.template || "unknown"} layout against original documents, then version the template after tests.`;
  }
  return `Keep the correction on this document. Propose a targeted ${item.template || item.documentType} parser review for ${item.fieldName || "the disputed field"}.`;
}

export type UnknownLayoutGroup = {
  signature: string;
  documents: number;
  representativeDocumentId: string;
  exampleDocumentIds: string[];
};

export function groupUnknownLayouts(results: ShadowDocumentResult[]): UnknownLayoutGroup[] {
  const groups = new Map<string, UnknownLayoutGroup>();
  for (const row of results) {
    const unknown =
      row.extractionStatus === "UNKNOWN_TEMPLATE" ||
      row.exceptions.some((item) => item.category === "unknown_template") ||
      row.template === "unknown" ||
      !row.template;
    if (!unknown) continue;
    const signature = `${row.expectedDocumentType}:${layoutSignature(row.ocrText)}`;
    const current = groups.get(signature) || {
      signature,
      documents: 0,
      representativeDocumentId: row.documentId,
      exampleDocumentIds: [],
    };
    current.documents += 1;
    if (current.exampleDocumentIds.length < 5) current.exampleDocumentIds.push(row.documentId);
    groups.set(signature, current);
  }
  return [...groups.values()].sort((left, right) => right.documents - left.documents);
}

export type ReviewBatch = {
  documentType: string;
  pending: number;
  reviewed: number;
  systemIssues: number;
  adminReview: number;
};

export function buildReviewBatches(
  rows: Array<{ expectedDocumentType: string; reviewStatus: string; queues: string[] }>
): ReviewBatch[] {
  const batches = new Map<string, ReviewBatch>();
  for (const row of rows) {
    const current = batches.get(row.expectedDocumentType) || {
      documentType: row.expectedDocumentType,
      pending: 0,
      reviewed: 0,
      systemIssues: 0,
      adminReview: 0,
    };
    if (row.reviewStatus === "pending") current.pending += 1;
    if (row.reviewStatus === "reviewed") current.reviewed += 1;
    if (row.queues.includes("SYSTEM_ISSUE")) current.systemIssues += 1;
    if (row.queues.includes("ADMIN_REVIEW_REQUIRED")) current.adminReview += 1;
    batches.set(row.expectedDocumentType, current);
  }
  return [...batches.values()].sort((left, right) => right.pending - left.pending);
}
