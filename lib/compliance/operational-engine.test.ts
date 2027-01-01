import assert from "node:assert/strict";
import test from "node:test";
import { evaluateOperationalCompliance, type OperationalDriverInput } from "./operational-engine";

const today = "2026-12-30";

function base(): OperationalDriverInput {
  return {
    driverId: "d1",
    accountStatus: "approved",
    firstName: "Alex",
    lastName: "Smith",
    email: "a@example.com",
    phone: "07000000000",
    dateOfBirth: "1990-10-15",
    address: "1 High Street",
    postcode: "SW1A 1AA",
    profilePhotoApproved: true,
    assessmentAccepted: true,
    today,
    documents: [
      { documentType: "driving_licence", status: "approved", expiryDate: "2030-10-15", fileUrl: "x" },
      { documentType: "pco_licence", status: "approved", expiryDate: "2027-01-01", fileUrl: "x", issuingAuthority: "TfL" },
      { documentType: "proof_of_address", status: "approved", expiryDate: null, fileUrl: "x" },
      { documentType: "bank_statement", status: "approved", expiryDate: null, fileUrl: "x" },
    ],
    vehicles: [
      {
        vehicleId: "v1",
        year: 2024,
        plate: "AB12CDE",
        documents: [
          { documentType: "phv_licence", status: "approved", expiryDate: "2027-01-01", fileUrl: "x", issuingAuthority: "Transport for London", licenceGrantDate: "2026-10-01" },
          { documentType: "insurance_certificate", status: "approved", expiryDate: "2027-01-01", fileUrl: "x", hireAndReward: "yes" },
          { documentType: "mot_certificate", status: "approved", expiryDate: "2027-06-01", fileUrl: "x", testDate: "2026-10-01", testResult: "PASS" },
          { documentType: "v5c_logbook", status: "approved", expiryDate: null, fileUrl: "x", firstRegistrationDate: "2024-01-10" },
          { documentType: "vehicle_photo_exterior_front", status: "approved", expiryDate: null, fileUrl: "x" },
          { documentType: "vehicle_photo_exterior_rear", status: "approved", expiryDate: null, fileUrl: "x" },
          { documentType: "vehicle_photo_interior_front", status: "approved", expiryDate: null, fileUrl: "x" },
          { documentType: "vehicle_photo_interior_rear", status: "approved", expiryDate: null, fileUrl: "x" },
        ],
      },
    ],
  };
}

test("missing vehicle year is a commercial age-policy failure", () => {
  const input = base();
  input.vehicles[0].year = null;
  const result = evaluateOperationalCompliance(input);
  assert.equal(result.currentlyCompliant, true);
  assert.equal(result.reasons.some((reason) => reason.code === "vehicle_year_policy"), true);
  assert.equal(result.eligibleForActivation, false);
});

test("UK photocard satisfies identity and optional counterpart is not required", () => {
  const result = evaluateOperationalCompliance(base());
  assert.equal(result.currentlyCompliant, true);
  assert.equal(result.eligibleForActivation, true);
  assert.equal(result.reasons.some((reason) => reason.code.includes("counterpart")), false);
});

test("OCR incompleteness is not used as a compliance failure", () => {
  const input = base();
  const result = evaluateOperationalCompliance(input);
  assert.equal(result.currentlyCompliant, true);
});

test("Exterior Side is not required and original Interior Front and Rear remain required", () => {
  const input = base();
  input.vehicles[0].documents = input.vehicles[0].documents.filter(
    (doc) => doc.documentType !== "vehicle_photo_interior_rear"
  );
  const result = evaluateOperationalCompliance(input);
  assert.equal(result.eligibleForActivation, false);
  assert.equal(result.reasons.some((reason) => reason.code === "vehicle_photo_interior_rear_missing"), true);
  assert.equal(result.reasons.some((reason) => reason.code === "vehicle_photo_exterior_side_missing"), false);
});

test("bank statement does not block operational job compliance", () => {
  const input = base();
  input.documents = input.documents.filter((doc) => doc.documentType !== "bank_statement");
  const result = evaluateOperationalCompliance(input);
  assert.equal(result.currentlyCompliant, true);
  assert.equal(result.eligibleForActivation, false);
});

test("authority mismatch is a legal review reason", () => {
  const input = base();
  input.vehicles[0].documents[0].issuingAuthority = "Hertsmere";
  const result = evaluateOperationalCompliance(input);
  assert.equal(result.currentlyCompliant, false);
  assert.equal(result.reasons.some((reason) => reason.code === "authority_mismatch"), true);
  assert.equal(result.legalFailuresHaveNoGrace, true);
});

test("unclear authority is a verification check, not a confirmed mismatch", () => {
  const input = base();
  input.documents[1].issuingAuthority = "see licence notes";
  const result = evaluateOperationalCompliance(input);
  assert.equal(result.currentlyCompliant, false);
  assert.equal(result.reasons.some((reason) => reason.code === "authority_needs_check"), true);
  assert.equal(result.reasons.some((reason) => reason.code === "authority_mismatch"), false);
});

test("jobs after enforcement require an approved account even when documents are currently compliant", () => {
  const input = base();
  input.accountStatus = "pending_approval";
  const result = evaluateOperationalCompliance(input);
  assert.equal(result.currentlyCompliant, true);
  assert.equal(result.jobEligibleIfEnforced, false);
});

test("30-day grace applies only to internal requirements, not expired legal documents", () => {
  const internal = base();
  internal.address = "";
  internal.postcode = "";
  const internalResult = evaluateOperationalCompliance(internal);
  assert.equal(internalResult.currentlyCompliant, true);
  assert.equal(internalResult.internalRemediationOpen, true);
  assert.equal(internalResult.internalGraceDays, 30);
  assert.equal(internalResult.graceAppliesOnlyToInternal, true);
  assert.equal(internalResult.legalFailuresHaveNoGrace, false);

  const expired = base();
  expired.documents[0].expiryDate = "2026-12-01";
  const expiredResult = evaluateOperationalCompliance(expired);
  assert.equal(expiredResult.currentlyCompliant, false);
  assert.equal(expiredResult.reasons.some((reason) => reason.code === "driving_licence_expired"), true);
  assert.equal(expiredResult.reasons.find((reason) => reason.code === "driving_licence_expired")?.remediableInternal, false);
  assert.equal(expiredResult.legalFailuresHaveNoGrace, true);
});

test("historically approved wrong MOT remains legally non-compliant even when OCR authority is TfL", () => {
  const input = base();
  input.documents[1].issuingAuthority = "TfL";
  input.vehicles[0].documents[2] = {
    documentType: "mot_certificate",
    status: "approved",
    expiryDate: "2027-11-24",
    fileUrl: "x",
    classifiedAs: "phv_licence",
    classificationMismatch: true,
    extractionStatus: "WRONG_DOCUMENT",
  };
  const result = evaluateOperationalCompliance(input);
  assert.equal(result.currentlyCompliant, false);
  assert.equal(result.reasons.some((reason) => reason.code === "mot_certificate_wrong_document"), true);
  assert.equal(result.reasons.some((reason) => reason.code === "mot_needs_date_check"), false);
  assert.equal(result.legalFailuresHaveNoGrace, true);
});

test("a wrong MOT document is invalid even when operator due dates cannot be calculated", () => {
  const input = base();
  input.vehicles[0].documents[2] = {
    documentType: "mot_certificate",
    status: "approved",
    expiryDate: null,
    fileUrl: "x",
    classifiedAs: "phv_licence",
    classificationMismatch: true,
    extractionStatus: "WRONG_DOCUMENT",
  };
  input.vehicles[0].documents[3].firstRegistrationDate = null;
  const result = evaluateOperationalCompliance(input);
  assert.equal(result.currentlyCompliant, false);
  assert.equal(result.reasons.some((reason) => reason.code === "mot_certificate_wrong_document"), true);
  assert.equal(result.reasons.some((reason) => reason.code === "mot_needs_date_check"), false);
});

test("Hertsmere MOT without first registration stays restricted and has no 30-day grace", () => {
  const input = base();
  input.documents[1].issuingAuthority = "Hertsmere";
  input.vehicles[0].documents[0].issuingAuthority = "Hertsmere";
  input.vehicles[0].documents[2] = {
    documentType: "mot_certificate",
    status: "approved",
    expiryDate: "2027-03-16",
    fileUrl: "x",
    testDate: "2026-03-11",
  };
  input.vehicles[0].documents[3].firstRegistrationDate = null;
  const result = evaluateOperationalCompliance(input);
  assert.equal(result.currentlyCompliant, false);
  assert.equal(result.reasons.some((reason) => reason.code === "mot_needs_date_check"), true);
  assert.equal(result.reasons.find((reason) => reason.code === "mot_needs_date_check")?.remediableInternal, false);
  assert.equal(result.legalFailuresHaveNoGrace, true);
});

test("a TfL exempt vehicle is not blocked only because the MOT slot contains another document", () => {
  const input = base();
  input.vehicles[0].year = 2026;
  input.vehicles[0].documents[2] = {
    documentType: "mot_certificate",
    status: "approved",
    expiryDate: null,
    fileUrl: "x",
    classifiedAs: "phv_licence",
    classificationMismatch: true,
    extractionStatus: "WRONG_DOCUMENT",
  };
  const v5c = input.vehicles[0].documents.find((doc) => doc.documentType === "v5c_logbook");
  if (v5c) v5c.firstRegistrationDate = "2026-11-18";
  const result = evaluateOperationalCompliance(input);
  assert.equal(result.currentlyCompliant, true);
  assert.equal(result.reasons.some((reason) => reason.code === "mot_certificate_wrong_document"), false);
  assert.equal(result.reasons.some((reason) => reason.code === "mot_slot_irrelevant"), true);
  assert.equal(result.reasons.some((reason) => reason.code === "mot_certificate_missing"), false);
});

test("an administrator confirmed first registration changes the MOT exemption result", () => {
  const input = base();
  input.vehicles[0].documents = input.vehicles[0].documents.filter((doc) => doc.documentType !== "mot_certificate");
  const v5c = input.vehicles[0].documents.find((doc) => doc.documentType === "v5c_logbook");
  if (v5c) v5c.firstRegistrationDate = "2024-01-10";
  const before = evaluateOperationalCompliance(input);
  assert.equal(before.reasons.some((reason) => reason.code === "mot_certificate_missing"), true);
  if (v5c) v5c.firstRegistrationDate = "2026-11-18";
  const after = evaluateOperationalCompliance(input);
  assert.equal(after.reasons.some((reason) => reason.code === "mot_certificate_missing"), false);
  assert.equal(after.currentlyCompliant, true);
});

test("a TfL vehicle inside the new-vehicle exemption is not treated as missing MOT", () => {
  const input = base();
  input.vehicles[0].documents = input.vehicles[0].documents.filter((doc) => doc.documentType !== "mot_certificate");
  const v5c = input.vehicles[0].documents.find((doc) => doc.documentType === "v5c_logbook");
  if (v5c) v5c.firstRegistrationDate = "2026-11-18";
  const result = evaluateOperationalCompliance(input);
  assert.equal(result.reasons.some((reason) => reason.code === "mot_certificate_missing"), false);
  assert.equal(result.currentlyCompliant, true);
});

test("missing mandatory photographs keep documentary compliance but block activation", () => {
  const input = base();
  input.vehicles[0].documents = input.vehicles[0].documents.filter((doc) => !doc.documentType.startsWith("vehicle_photo_"));
  const result = evaluateOperationalCompliance(input);
  assert.equal(result.currentlyCompliant, true);
  assert.equal(result.eligibleForActivation, false);
  assert.equal(result.reasons.some((reason) => reason.code.endsWith("_missing") && reason.scope === "activation"), true);
});
