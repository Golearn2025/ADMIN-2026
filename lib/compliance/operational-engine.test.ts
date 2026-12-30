import assert from "node:assert/strict";
import test from "node:test";
import { evaluateOperationalCompliance } from "./operational-engine";

const today = "2026-12-30";

function base() {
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
          { documentType: "phv_licence", status: "approved", expiryDate: "2027-01-01", fileUrl: "x", issuingAuthority: "Transport for London" },
          { documentType: "insurance_certificate", status: "approved", expiryDate: "2027-01-01", fileUrl: "x" },
          { documentType: "mot_certificate", status: "approved", expiryDate: "2027-06-01", fileUrl: "x", testDate: "2026-10-01" },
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
  internal.profilePhotoApproved = false;
  internal.vehicles[0].documents = internal.vehicles[0].documents.filter(
    (doc) => doc.documentType !== "vehicle_photo_interior_rear"
  );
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
