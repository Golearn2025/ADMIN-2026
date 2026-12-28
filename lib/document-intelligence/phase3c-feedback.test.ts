import assert from "node:assert/strict";
import test from "node:test";
import { addressesCompatible } from "./shadow/compare";
import { buildCorrectionRecord, groupCorrectionFeedback, groupUnknownLayouts, layoutSignature } from "./shadow/feedback";
import { documentReviewStatus } from "./shadow/workspace";
import type { CorrectionRecord, ShadowDocumentResult, ShadowReviewDecision } from "./shadow/types";

function sampleRow(overrides: Partial<ShadowDocumentResult> = {}): ShadowDocumentResult {
  return {
    documentId: "doc-1",
    driverId: "drv-1",
    vehicleId: null,
    entityType: "driver_document",
    expectedDocumentType: "phv_licence",
    actualDocumentType: "phv_licence",
    issuingAuthority: "Hertsmere",
    insuranceProvider: null,
    template: "hertsmere-phv",
    templateVersion: "2026-12-28.3c",
    ocrEngineVersion: "rapidocr-ppocrv6",
    fileFingerprint: "abc",
    mimeType: "image/jpeg",
    pageCount: 1,
    pagesProcessed: 1,
    pages: [],
    extractedFields: { expiry_date: "01/01/2026" },
    fieldEvidence: {
      expiry_date: {
        value: "01/01/2026",
        normalizedValue: "2026-01-01",
        sourcePage: 1,
        sourceLabel: "Expiry date",
        evidenceText: "Expiry 01/01/2026",
        status: "EXTRACTED",
        templateVersion: "2026-12-28.3c",
        ocrEngineVersion: "rapidocr-ppocrv6",
      },
    },
    extractionStatus: "NEEDS_REVIEW",
    ocrText: "Hertsmere Borough Council\nPrivate Hire Vehicle Licence\nExpiry 01/01/2026",
    processingDurationMs: 10,
    previousOcrFields: {},
    declaredFields: {},
    confirmedFields: {},
    adminConfirmed: false,
    fieldDiffs: [],
    exceptions: [{ category: "missing_required_information", severity: "high", fieldKey: "expiry_date", reason: "expiry missing", recommendedAction: "review" }],
    error: null,
    processedAt: "2026-12-28T00:00:00.000Z",
    ...overrides,
  };
}

test("address comparison keeps house, flat and postcode differences", () => {
  assert.equal(addressesCompatible("Flat 2 10 High Street SW1A 1AA", "Flat 2 10 High Street SW1A 1AA"), true);
  assert.equal(addressesCompatible("Flat 2 10 High Street SW1A 1AA", "Flat 3 10 High Street SW1A 1AA"), false);
  assert.equal(addressesCompatible("10 High Street SW1A 1AA", "12 High Street SW1A 1AA"), false);
  assert.equal(addressesCompatible("10 High Street SW1A 1AA", "10 High Street SW1A 2BB"), false);
});

test("correction records keep extraction context without document images", () => {
  const decision: ShadowReviewDecision = {
    documentId: "doc-1",
    fieldKey: "expiry_date",
    action: "correct_value",
    value: "02/02/2027",
    note: null,
    decidedAt: "2026-12-28T01:00:00.000Z",
    correctionReason: "WRONG_FIELD_MAPPING",
  };
  const record = buildCorrectionRecord({ row: sampleRow(), decision });
  assert.equal(record.originalExtractedValue, "01/01/2026");
  assert.equal(record.correctedValue, "02/02/2027");
  assert.equal(record.correctionReason, "WRONG_FIELD_MAPPING");
  assert.equal(record.sourcePage, 1);
  assert.equal("ocrText" in record, false);
});

test("recurring corrections identify other documents on the same template field", () => {
  const corrections: CorrectionRecord[] = [
    {
      documentId: "doc-1",
      documentType: "phv_licence",
      template: "hertsmere-phv",
      templateVersion: "2026-12-28.3c",
      authorityOrProvider: "Hertsmere",
      fieldName: "expiry_date",
      originalExtractedValue: "01/01/2026",
      correctedValue: "02/02/2027",
      correctionReason: "WRONG_FIELD_MAPPING",
      sourcePage: 1,
      fieldEvidence: "Expiry",
      ocrEngineVersion: "rapidocr-ppocrv6",
      fileFingerprint: "abc",
      reviewedAt: "2026-12-28T01:00:00.000Z",
      administratorDecision: "correct_value",
    },
  ];
  const groups = groupCorrectionFeedback(corrections, [
    sampleRow(),
    sampleRow({ documentId: "doc-2" }),
    sampleRow({ documentId: "doc-3", template: "tfl-phv", issuingAuthority: "TfL" }),
  ]);
  assert.equal(groups[0]?.affectedDocuments, 2);
  assert.match(groups[0]?.suggestedParserImprovement || "", /do not copy/i);
});

test("unknown layouts group similar documents instead of treating each file as unique", () => {
  const groups = groupUnknownLayouts([
    sampleRow({
      documentId: "u1",
      extractionStatus: "UNKNOWN_TEMPLATE",
      template: "unknown",
      ocrText: "Private hire vehicle licence council certificate",
      exceptions: [{ category: "unknown_template", severity: "high", fieldKey: null, reason: "unknown", recommendedAction: "review" }],
    }),
    sampleRow({
      documentId: "u2",
      extractionStatus: "UNKNOWN_TEMPLATE",
      template: "unknown",
      ocrText: "Council private hire vehicle licence certificate",
      exceptions: [{ category: "unknown_template", severity: "high", fieldKey: null, reason: "unknown", recommendedAction: "review" }],
    }),
  ]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0]?.documents, 2);
  assert.equal(layoutSignature("Private hire vehicle licence"), layoutSignature("Vehicle licence private hire"));
});

test("undoing a shadow decision returns the document to pending review", () => {
  const row = sampleRow();
  const decisions: ShadowReviewDecision[] = [
    {
      documentId: "doc-1",
      fieldKey: "expiry_date",
      action: "correct_value",
      value: "02/02/2027",
      note: null,
      decidedAt: "2026-12-28T01:00:00.000Z",
      correctionReason: "WRONG_FIELD_MAPPING",
    },
    {
      documentId: "doc-1",
      fieldKey: null,
      action: "undo_last",
      value: null,
      note: "undo",
      decidedAt: "2026-12-28T01:05:00.000Z",
    },
  ];
  assert.equal(documentReviewStatus(row, decisions), "pending");
});
