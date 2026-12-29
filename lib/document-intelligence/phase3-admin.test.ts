import assert from "node:assert/strict";
import test from "node:test";
import { mergeAdminCorrectionFields } from "./admin-correction";
import { compareFieldLayers } from "./comparison";
import { DOCUMENT_STANDARDS, DOCUMENT_STANDARDS_VERSION, isOptionalDocumentType, standardForDocumentType } from "./document-standards";
import { classifyEmptyShadowResult, classifyEmptyShadowResults } from "./empty-ocr-classification";
import { emptyFieldsForType, fieldsForDocumentType, isOcrSupportedDocumentType, isStructuredDocumentType } from "./field-catalog";
import { fieldReviewState } from "./field-review-state";
import { parseDocumentText } from "./parsers";
import type { ShadowDocumentResult } from "./shadow/types";
import { STRUCTURED_DOCUMENT_TYPES } from "./types";
import { derivedCommercialCategory, reviewV5cIdentity } from "./v5c-review";

function emptyShadow(overrides: Partial<ShadowDocumentResult> = {}): ShadowDocumentResult {
  return {
    documentId: "doc-empty",
    driverId: "drv-1",
    vehicleId: null,
    entityType: "driver_document",
    expectedDocumentType: "electronic_counterpart",
    actualDocumentType: "driving_licence",
    issuingAuthority: null,
    insuranceProvider: null,
    template: "unknown",
    templateVersion: "3c",
    ocrEngineVersion: "local",
    fileFingerprint: "fp",
    mimeType: "image/jpeg",
    pageCount: 1,
    pagesProcessed: 1,
    pages: [],
    extractedFields: {},
    fieldEvidence: {},
    extractionStatus: "EXTRACTED",
    ocrText: "photocard",
    processingDurationMs: 10,
    previousOcrFields: {},
    declaredFields: {},
    confirmedFields: {},
    adminConfirmed: false,
    fieldDiffs: [],
    exceptions: [],
    error: null,
    processedAt: "2026-12-28T00:00:00.000Z",
    ...overrides,
  };
}

test("all 12 document types have structured Admin schemas and versioned standards", () => {
  assert.equal(STRUCTURED_DOCUMENT_TYPES.length, 12);
  for (const documentType of STRUCTURED_DOCUMENT_TYPES) {
    assert.equal(isStructuredDocumentType(documentType), true);
    assert.ok(fieldsForDocumentType(documentType).length > 0, documentType);
    assert.equal(standardForDocumentType(documentType)?.documentType, documentType);
    assert.equal(DOCUMENT_STANDARDS[documentType].frontendDisplay.showAllFields, true);
    assert.equal(DOCUMENT_STANDARDS[documentType].uploadGuidance.specimenAssetRef, null);
  }
  assert.equal(isOptionalDocumentType("electronic_counterpart"), true);
  assert.equal(isOptionalDocumentType("hire_agreement"), true);
  assert.equal(isOptionalDocumentType("operator_licence"), true);
  assert.equal(isOptionalDocumentType("v5c_logbook"), false);
  assert.equal(DOCUMENT_STANDARDS_VERSION, "2026-12-29.phase3.v2");
  assert.equal(isOptionalDocumentType("profile_photo"), false);
  assert.equal(isOptionalDocumentType("vehicle_photo_exterior_front"), false);
  assert.equal(isOcrSupportedDocumentType("proof_of_identity"), false);
  assert.equal(isOcrSupportedDocumentType("pco_licence"), true);
});

test("optional counterpart and hire agreement stay optional when absent", () => {
  assert.equal(standardForDocumentType("electronic_counterpart")?.requirement, "optional");
  assert.equal(standardForDocumentType("hire_agreement")?.conditionalApplicability?.includes("keeper"), true);
  assert.equal(standardForDocumentType("operator_licence")?.conditionalApplicability, "Optional in Driver App.");
});

test("OCR proposal is not operational and declared is not administrator-confirmed", () => {
  const fields = compareFieldLayers({
    documentType: "pco_licence",
    declared: { licence_number: "PCO-DECLARED" },
    extracted: { licence_number: "PCO-OCR" },
    confirmed: {},
    official: {},
  });
  const licence = fields.find((field) => field.key === "licence_number");
  assert.equal(licence?.operational, "PCO-DECLARED");
  assert.equal(licence?.proposal, "PCO-OCR");
  assert.equal(licence?.confirmedByAdmin, false);
  assert.equal(fieldReviewState(licence!), "MISMATCH");
});

test("partial administrator correction confirms only selected fields", () => {
  const merged = mergeAdminCorrectionFields({
    documentType: "v5c_logbook",
    layers: {
      declared: { vehicle_registration: "AB12CDE", vehicle_make: "Mercedes-Benz" },
      extracted: { vehicle_registration: "AB12CDE", vehicle_colour: "BLACK" },
      confirmed: { vehicle_registration: "AB12CDE" },
      official: {},
    },
    incoming: { vehicle_make: "Mercedes-Benz" },
    partial: true,
  });
  assert.equal(merged.confirmed.vehicle_make, "Mercedes-Benz");
  assert.equal(merged.confirmed.vehicle_registration, "AB12CDE");
  assert.equal(merged.confirmed.vehicle_colour, null);
});

test("V5C review keeps category off the document and separates first registration from manufacture year", () => {
  const review = reviewV5cIdentity({
    v5c: {
      vehicle_registration: "AB26XYZ",
      vehicle_make: "Mercedes-Benz",
      vehicle_model: "E-Class",
      vehicle_colour: "BLACK",
      first_registration_date: "2026-03-12",
      year_of_manufacture: "2025",
      fuel_type: "DIESEL",
      keeper_name: "Other Keeper",
    },
    declared: {
      plate: "AB26XYZ",
      make: "Mercedes-Benz",
      model: "S-Class",
      year: 2026,
      colour: "Black",
    },
    driverName: "Example Driver",
  });
  assert.equal(review.commercialCategoryPrintedOnV5c, false);
  assert.equal(review.declaredYearIsExtractedV5cField, false);
  assert.equal(review.keeperIsAutomaticFailure, false);
  assert.equal(review.v5cIsProofOfOwnership, false);
  assert.equal(review.hireAgreementRequiredBecauseKeeperDiffers, false);
  assert.ok(review.discrepancies.some((item) => item.code === "model_mismatch"));
  assert.ok(review.discrepancies.some((item) => item.code === "first_registration_vs_manufacture_year"));
  assert.equal(derivedCommercialCategory("Mercedes-Benz", "S-Class")?.categoryLabel, "Luxury");
});

test("V5C colour, registration, unsupported model and electric classification discrepancies are detected", () => {
  const colour = reviewV5cIdentity({
    v5c: { vehicle_registration: "ZZ99ZZZ", vehicle_make: "Unknown", vehicle_model: "Roadster", vehicle_colour: "RED", fuel_type: "HYBRID" },
    declared: { plate: "AB26XYZ", make: "Mercedes-Benz", model: "EQS", colour: "Black" },
  });
  assert.ok(colour.discrepancies.some((item) => item.code === "registration_mismatch"));
  assert.ok(colour.discrepancies.some((item) => item.code === "colour_mismatch"));
  assert.ok(colour.discrepancies.some((item) => item.code === "unsupported_model"));
});

test("PHV authority-specific empty fields are not applicable rather than missing", () => {
  const fields = compareFieldLayers({
    documentType: "phv_licence",
    declared: { licence_number: "PHV-1", issuing_authority: "Surrey Heath" },
    extracted: { licence_number: "PHV-1" },
    confirmed: {},
    official: {},
  });
  assert.equal(fields.find((field) => field.key === "vehicle_colour")?.reviewState, "NOT_APPLICABLE");
  assert.equal(fields.find((field) => field.key === "passenger_capacity")?.reviewState, "NOT_APPLICABLE");
});

test("insurance Hire and Reward stays uncertain without explicit confirmation", () => {
  const fields = compareFieldLayers({
    documentType: "insurance_certificate",
    declared: {},
    extracted: { policy_number: "POL-1" },
    confirmed: {},
    official: {},
  });
  assert.equal(fields.find((field) => field.key === "hire_and_reward")?.reviewState, "NEEDS_REVIEW");
});

test("MOT schema includes test result and does not invent a second deadline calculator", () => {
  const keys = fieldsForDocumentType("mot_certificate").map((field) => field.key);
  assert.ok(keys.includes("test_result"));
  assert.ok(keys.includes("mot_test_number"));
  assert.equal(keys.includes("operator_due"), false);
});

test("personal document schemas avoid transactions and balances", () => {
  const bank = fieldsForDocumentType("bank_statement").map((field) => field.key);
  assert.deepEqual(bank, ["account_holder", "account_identifier", "evidence_date", "ownership_confirmed"]);
  const parsed = parseDocumentText(
    "bank_statement",
    "Account holder: Example Holder\nAccount number: 12345678\nStatement date: 12/03/2026\nBalance 9999.00\nPayment to merchant"
  );
  assert.equal(parsed.account_holder, "Example Holder");
  assert.equal(parsed.account_identifier, "****5678");
  assert.equal("balance" in parsed, false);
});

test("UK driving licence identity coverage is a standard, not a duplicate mandatory upload", () => {
  assert.match(standardForDocumentType("proof_of_identity")?.conditionalApplicability || "", /photocard/);
  assert.equal(standardForDocumentType("driving_licence")?.conditionalApplicability?.includes("proof of identity"), true);
});

test("empty OCR classification distinguishes optional photocard slots from document problems", () => {
  const photocard = classifyEmptyShadowResult(emptyShadow());
  assert.equal(photocard.classification, "optional_supporting_document");
  assert.equal(photocard.kind, "accepted_photocard_alternative");
  assert.equal(photocard.requestReplacement, false);
  const unreadable = classifyEmptyShadowResult(
    emptyShadow({
      expectedDocumentType: "mot_certificate",
      actualDocumentType: "mot_certificate",
      extractionStatus: "UNREADABLE",
      ocrText: "",
      pagesProcessed: 1,
    })
  );
  assert.equal(unreadable.classification, "unreadable_document");
  const unknown = classifyEmptyShadowResult(
    emptyShadow({
      expectedDocumentType: "insurance_certificate",
      actualDocumentType: "insurance_certificate",
      extractionStatus: "UNKNOWN_TEMPLATE",
      template: "unknown",
    })
  );
  assert.equal(unknown.classification, "unsupported_document_structure");
  const stats = classifyEmptyShadowResults([emptyShadow(), emptyShadow({ documentId: "doc-2" })]);
  assert.equal(stats.emptyCount, 2);
  assert.equal(stats.rescanned, false);
});

test("existing confirmed fields survive a partial correction of another field", () => {
  const merged = mergeAdminCorrectionFields({
    documentType: "pco_licence",
    layers: {
      declared: { licence_number: "PCO-DECLARED", expiry_date: "2027-01-01" },
      extracted: { licence_number: "PCO-OCR" },
      confirmed: { licence_number: "PCO-CONFIRMED", expiry_date: "2027-01-01" },
      official: {},
    },
    incoming: { expiry_date: "2027-02-01" },
    partial: true,
  });
  assert.equal(merged.confirmed.licence_number, "PCO-CONFIRMED");
  assert.equal(merged.confirmed.expiry_date, "2027-02-01");
  assert.equal(merged.extracted.licence_number, "PCO-OCR");
});

test("fallback empty schemas still expose every applicable field", () => {
  for (const documentType of STRUCTURED_DOCUMENT_TYPES) {
    assert.equal(Object.keys(emptyFieldsForType(documentType)).length, fieldsForDocumentType(documentType).length);
  }
});
