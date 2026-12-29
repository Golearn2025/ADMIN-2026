import assert from "node:assert/strict";
import test from "node:test";
import { mergeAdminCorrectionFields } from "./admin-correction";
import { compareFieldLayers } from "./comparison";
import { resolveDocumentStatusDimensions, fieldRequirement } from "./document-status-dimensions";
import { dataCheckLabel, documentStatusLabel } from "@/lib/features/documents/document-display";
import { previewSessionKey } from "./preview-url";
import {
  drivingLicenceCanSatisfyIdentity,
  identityAlternativeEvidenceReview,
  reviewOptionalSupportingEvidence,
  reviewProofOfAddressEvidence,
} from "./supporting-evidence";
import { reviewV5cIdentity } from "./v5c-review";
import { emptyFieldsForType } from "./field-catalog";

function fields(documentType: string, layers: {
  declared?: Record<string, string | null>;
  extracted?: Record<string, string | null>;
  confirmed?: Record<string, string | null>;
  official?: Record<string, string | null>;
}) {
  return compareFieldLayers({
    documentType,
    declared: { ...emptyFieldsForType(documentType), ...(layers.declared || {}) },
    extracted: { ...emptyFieldsForType(documentType), ...(layers.extracted || {}) },
    confirmed: { ...emptyFieldsForType(documentType), ...(layers.confirmed || {}) },
    official: { ...emptyFieldsForType(documentType), ...(layers.official || {}) },
  });
}

test("approved document without OCR is not treated as a missing document", () => {
  const dimensions = resolveDocumentStatusDimensions({
    documentType: "proof_of_identity",
    status: "approved",
    fileUrl: "https://example.invalid/identity.jpg",
    fields: fields("proof_of_identity", {}),
  });
  assert.equal(dimensions.approval, "approved");
  assert.equal(dimensions.extraction, "not_extracted");
  assert.equal(dimensions.existingDocumentWithoutOcr, true);
  assert.equal(dimensions.missingPhysicalDocument, false);
  assert.equal(dimensions.listDataCheck, "Existing document without OCR");
  assert.notEqual(dimensions.listDataCheck, "Incomplete");
  assert.equal(documentStatusLabel("approved"), "Approved");
});

test("approved document with partial extraction stays distinct from missing information", () => {
  const dimensions = resolveDocumentStatusDimensions({
    documentType: "mot_certificate",
    status: "approved",
    fileUrl: "https://example.invalid/mot.jpg",
    extractedAt: "2026-12-28T00:00:00.000Z",
    fields: fields("mot_certificate", {
      confirmed: {
        vehicle_registration: "AB12CDE",
        mot_test_number: "MOT-1",
        test_date: "2026-03-12",
        expiry_date: "2027-03-11",
      },
      extracted: {
        vehicle_registration: "AB12CDE",
        mot_test_number: "MOT-1",
        test_date: "2026-03-12",
        expiry_date: "2027-03-11",
      },
    }),
  });
  assert.equal(dimensions.extraction, "partially_extracted");
  assert.equal(dimensions.listDataCheck, "Existing document with partial extraction");
  assert.equal(dimensions.operationalCompliance.infersFromOcrCompleteness, false);
});

test("missing physical document and missing optional document use distinct labels", () => {
  const missing = resolveDocumentStatusDimensions({
    documentType: "pco_licence",
    status: "missing",
    fileUrl: null,
    fields: fields("pco_licence", {}),
  });
  const optional = resolveDocumentStatusDimensions({
    documentType: "electronic_counterpart",
    status: "missing",
    fileUrl: null,
    fields: fields("electronic_counterpart", {}),
  });
  assert.equal(missing.listDataCheck, "Missing physical document");
  assert.equal(optional.listDataCheck, "Optional document not provided");
  assert.equal(documentStatusLabel("missing"), "Not provided");
});

test("missing optional field does not create operational failure", () => {
  assert.equal(fieldRequirement("mot_certificate", "mileage"), "optional");
  const dimensions = resolveDocumentStatusDimensions({
    documentType: "mot_certificate",
    status: "approved",
    fileUrl: "https://example.invalid/mot.jpg",
    extractedAt: "2026-12-28T00:00:00.000Z",
    fields: fields("mot_certificate", {
      confirmed: {
        vehicle_registration: "AB12CDE",
        mot_test_number: "MOT-1",
        test_date: "2026-03-12",
        expiry_date: "2027-03-11",
        test_result: "PASS",
      },
      extracted: {
        vehicle_registration: "AB12CDE",
        mot_test_number: "MOT-1",
        test_date: "2026-03-12",
        expiry_date: "2027-03-11",
        test_result: "PASS",
      },
    }),
  });
  assert.equal(dimensions.missingOptionalInformation, true);
  assert.equal(dimensions.listDataCheck.includes("Incomplete"), false);
  assert.match(dimensions.listDataCheck, /Confirmed/);
  assert.equal(dimensions.operationalCompliance.infersFromOcrCompleteness, false);
});

test("missing operationally critical OCR is not treated as proof the document lacks the value", () => {
  const dimensions = resolveDocumentStatusDimensions({
    documentType: "insurance_certificate",
    status: "approved",
    fileUrl: "https://example.invalid/insurance.jpg",
    extractedAt: "2026-12-28T00:00:00.000Z",
    fields: fields("insurance_certificate", {
      extracted: { policy_number: "POL-1" },
    }),
  });
  assert.equal(fieldRequirement("insurance_certificate", "hire_and_reward"), "critical");
  assert.equal(dimensions.missingRequiredInformation, false);
  assert.equal(dimensions.extraction, "partially_extracted");
  assert.equal(dimensions.operationalCompliance.infersFromAdministratorApproval, false);
});

test("confirmed MOT without mileage remains confirmed and mileage stays optional", () => {
  const motFields = fields("mot_certificate", {
    confirmed: {
      vehicle_registration: "AB12CDE",
      mot_test_number: "MOT-1",
      test_date: "2026-03-12",
      expiry_date: "2027-03-11",
      test_result: "PASS",
    },
    extracted: {
      vehicle_registration: "AB12CDE",
      test_date: "2026-03-12",
      expiry_date: "2027-03-11",
      test_result: "PASS",
    },
  });
  const dimensions = resolveDocumentStatusDimensions({
    documentType: "mot_certificate",
    status: "approved",
    fileUrl: "https://example.invalid/mot.jpg",
    extractedAt: "2026-12-28T00:00:00.000Z",
    fields: motFields,
    motDue: {
      authority: "TfL",
      rule: "existing",
      testDate: "2026-03-12",
      certificateExpiry: "2027-03-11",
      firstRegistrationDate: null,
      operatorDue: "2026-09-12",
      complianceDue: "2026-09-12",
      exempt: false,
      needsDateCheck: false,
    },
  });
  assert.equal(motFields.find((field) => field.key === "mileage")?.confirmed, null);
  assert.match(dimensions.listDataCheck, /Confirmed/);
  assert.match(dimensions.operationalCompliance.label, /12\/09\/2026/);
});

test("authority-specific PHV fields do not invalidate an otherwise confirmed licence", () => {
  const phvFields = fields("phv_licence", {
    confirmed: {
      licence_number: "PHV-1",
      issuing_authority: "Surrey Heath",
      expiry_date: "2027-01-01",
      vehicle_registration: "AB12CDE",
      vehicle_make: "Mercedes-Benz",
      vehicle_model: "E-Class",
    },
    extracted: {
      licence_number: "PHV-1",
      issuing_authority: "Surrey Heath",
      expiry_date: "2027-01-01",
      vehicle_registration: "AB12CDE",
    },
  });
  assert.equal(phvFields.find((field) => field.key === "vehicle_colour")?.reviewState, "NOT_APPLICABLE");
  assert.equal(phvFields.find((field) => field.key === "passenger_capacity")?.reviewState, "NOT_APPLICABLE");
  const dimensions = resolveDocumentStatusDimensions({
    documentType: "phv_licence",
    status: "approved",
    fileUrl: "https://example.invalid/phv.jpg",
    extractedAt: "2026-12-28T00:00:00.000Z",
    fields: phvFields,
    adminConfirmed: true,
  });
  assert.equal(dimensions.listDataCheck.includes("Incomplete"), false);
  assert.match(dimensions.listDataCheck, /Confirmed/);
});

test("UK driving licence can satisfy identity even when an identity file already exists", () => {
  assert.equal(
    drivingLicenceCanSatisfyIdentity({ documentType: "driving_licence", fileUrl: "https://example.invalid/dl.jpg", status: "approved" }),
    true
  );
  const review = identityAlternativeEvidenceReview({
    identity: { fileUrl: "https://example.invalid/identity.jpg", status: "approved", adminConfirmed: false },
    drivingLicence: { documentType: "driving_licence", fileUrl: "https://example.invalid/dl.jpg", status: "approved", adminConfirmed: true },
  });
  assert.ok(review);
  assert.equal(review?.autoApprove, false);
  assert.match(review?.reason || "", /not automatically approved/);
  assert.match(review?.evidenceSource || "", /Proof of Identity file plus UK photocard/);
});

test("existing alternative identity file is kept and identity is not auto-approved", () => {
  const review = identityAlternativeEvidenceReview({
    identity: { fileUrl: "https://example.invalid/identity.jpg", status: "approved", adminConfirmed: false },
    drivingLicence: { documentType: "driving_licence", fileUrl: "https://example.invalid/dl.jpg", status: "approved", adminConfirmed: true },
  });
  assert.equal(review?.requestReplacement, false);
  assert.equal(review?.autoApprove, false);
});

test("insufficient address evidence is a review reason, not an automatic rejection", () => {
  const review = reviewProofOfAddressEvidence({
    record: {
      fileUrl: "https://example.invalid/address.jpg",
      classifiedAs: "driving_licence",
      classificationMismatch: true,
      status: "approved",
      fields: fields("proof_of_address", {}),
    },
  });
  assert.ok(review);
  assert.equal(review?.autoAccept, false);
  assert.equal(review?.autoReject, false);
  assert.equal(review?.requestReplacement, false);
  assert.match(review?.reason || "", /not accepted or rejected solely because it is a photocard/);
});

test("optional photocard counterpart is supporting evidence, not DVLA verification", () => {
  const review = reviewOptionalSupportingEvidence({
    record: {
      documentType: "electronic_counterpart",
      fileUrl: "https://example.invalid/counterpart.jpg",
      classifiedAs: "driving_licence",
      fields: fields("electronic_counterpart", {}),
    },
  });
  assert.equal(review?.kind, "optional_photocard_counterpart");
  assert.match(review?.verificationState || "", /not official DVLA verification/);
  const dimensions = resolveDocumentStatusDimensions({
    documentType: "electronic_counterpart",
    status: "approved",
    fileUrl: "https://example.invalid/counterpart.jpg",
    fields: fields("electronic_counterpart", {}),
  });
  assert.equal(dimensions.listDataCheck.includes("Incomplete"), false);
});

test("V5C uploaded as optional Hire Agreement is supporting vehicle evidence", () => {
  const review = reviewOptionalSupportingEvidence({
    record: {
      documentType: "hire_agreement",
      fileUrl: "https://example.invalid/hire.jpg",
      classifiedAs: "v5c_logbook",
      fields: fields("hire_agreement", { declared: { vehicle_registration: "AB12CDE" } }),
    },
  });
  assert.equal(review?.kind, "optional_v5c_hire_supporting");
  assert.match(review?.reason || "", /not a verified rental agreement/);
  assert.equal(review?.requestReplacement, false);
});

test("V5C model and colour mismatches stay visible and keeper difference is not automatic failure", () => {
  const review = reviewV5cIdentity({
    v5c: {
      vehicle_registration: "AB12CDE",
      vehicle_make: "Mercedes-Benz",
      vehicle_model: "E-Class",
      vehicle_colour: "RED",
      keeper_name: "Other Keeper",
    },
    declared: { plate: "AB12CDE", make: "Mercedes-Benz", model: "S-Class", colour: "Black", year: 2025 },
    driverName: "Example Driver",
  });
  assert.ok(review.discrepancies.some((item) => item.code === "model_mismatch"));
  assert.ok(review.discrepancies.some((item) => item.code === "colour_mismatch"));
  assert.equal(review.keeperDiffers, true);
  assert.equal(review.keeperIsAutomaticFailure, false);
  assert.equal(review.comparison.declaredModel, "S-Class");
  assert.equal(review.comparison.extractedModel, "E-Class");
  assert.equal(review.comparison.unavailableOcrIsNotConfirmedDiscrepancy, true);
  assert.equal(review.comparison.silentOverwrite, false);

  const missingOcr = reviewV5cIdentity({
    v5c: { vehicle_registration: "AB12CDE" },
    declared: { plate: "AB12CDE", make: "Mercedes-Benz", model: "S-Class", colour: "Black" },
  });
  assert.equal(missingOcr.discrepancies.some((item) => item.code === "colour_mismatch"), false);
  assert.equal(missingOcr.discrepancies.some((item) => item.code === "model_mismatch"), false);
});

test("preview navigation keys change with the document so stale previews cannot linger", () => {
  assert.notEqual(previewSessionKey("doc-1", "file-a"), previewSessionKey("doc-2", "file-b"));
  assert.equal(previewSessionKey("doc-1", "file-a"), previewSessionKey("doc-1", "file-a"));
});

test("status labels stay consistent for Admin list interfaces", () => {
  const record = {
    documentType: "pco_licence",
    status: "approved",
    fileUrl: "https://example.invalid/pco.jpg",
    fields: fields("pco_licence", {
      confirmed: { licence_number: "PCO-1", issuing_authority: "TfL", expiry_date: "2027-01-01" },
      extracted: { licence_number: "PCO-1", issuing_authority: "TfL", expiry_date: "2027-01-01" },
    }),
    extractedAt: "2026-12-28T00:00:00.000Z",
    adminConfirmed: true,
  };
  const first = dataCheckLabel(record);
  const second = dataCheckLabel(record);
  assert.equal(first, second);
  assert.equal(first.includes("Incomplete"), false);
  assert.equal(documentStatusLabel("pending"), "Pending review");
});

test("existing confirmations survive an isolated local correction fixture", () => {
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
});
