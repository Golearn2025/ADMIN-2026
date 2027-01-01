import assert from "node:assert/strict";
import test from "node:test";
import { classifyDriverLifecycle } from "@/lib/eligibility/driver-lifecycle";
import { evaluateOperationalCompliance, type OperationalDriverInput } from "./operational-engine";
import { resolveMotOperatorDue } from "./mot-due";
import { resolveOperationalDate } from "./evidence-resolution";
import { isAcceptedVehicleYear } from "@/lib/vehicles/year-policy";
import { filterWorkQueueRows } from "./fleet-payload";
import type { DriverFleetStatus } from "./fleet-driver-status";

const today = "2027-01-01";

function readyInput(): OperationalDriverInput {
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
      { documentType: "pco_licence", status: "approved", expiryDate: "2027-06-01", fileUrl: "x", issuingAuthority: "TfL" },
      { documentType: "proof_of_address", status: "approved", expiryDate: null, fileUrl: "x" },
      { documentType: "bank_statement", status: "approved", expiryDate: null, fileUrl: "x" },
    ],
    vehicles: [
      {
        vehicleId: "v1",
        year: 2024,
        plate: "AB12CDE",
        documents: [
          { documentType: "phv_licence", status: "approved", expiryDate: "2027-06-01", fileUrl: "x", issuingAuthority: "Transport for London", licenceGrantDate: "2026-10-01" },
          { documentType: "insurance_certificate", status: "approved", expiryDate: "2027-06-01", fileUrl: "x", hireAndReward: "yes" },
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

test("empty account, photo-only and partial applications stay Incomplete", () => {
  assert.equal(classifyDriverLifecycle({ status: "draft", is_approved: false, is_active: false }), "incomplete");
  assert.equal(classifyDriverLifecycle({ status: "draft", is_approved: false, is_active: true }), "incomplete");
});

test("complete submitted application stays Pending Approval", () => {
  assert.equal(
    classifyDriverLifecycle({ status: "pending_approval", is_approved: false, is_active: false, jobEligibility: "Not Eligible" }),
    "pending_approval"
  );
});

test("active account with pending or expired document is Not Ready", () => {
  assert.equal(
    classifyDriverLifecycle({ status: "approved", is_approved: true, is_active: true, jobEligibility: "Restricted" }),
    "active_not_ready"
  );
});

test("MOT test number and mileage stay optional", () => {
  const input = readyInput();
  const result = evaluateOperationalCompliance(input);
  assert.equal(result.currentlyCompliant, true);
  assert.equal(result.reasons.some((reason) => reason.message.toLowerCase().includes("test number")), false);
  assert.equal(result.reasons.some((reason) => reason.message.toLowerCase().includes("mileage")), false);
});

test("MOT FAIL and unknown result are explicit", () => {
  const failed = readyInput();
  failed.vehicles[0].documents = failed.vehicles[0].documents.map((doc) =>
    doc.documentType === "mot_certificate" ? { ...doc, testResult: "FAIL" } : doc
  );
  assert.equal(evaluateOperationalCompliance(failed).currentlyCompliant, false);
  const unknown = readyInput();
  unknown.vehicles[0].documents = unknown.vehicles[0].documents.map((doc) =>
    doc.documentType === "mot_certificate" ? { ...doc, testResult: null } : doc
  );
  assert.equal(evaluateOperationalCompliance(unknown).reasons.some((reason) => reason.code === "mot_result_unknown"), true);
});

test("MOT exemption does not require an MOT upload", () => {
  const mot = resolveMotOperatorDue({
    driverAuthority: "TfL",
    vehicleAuthority: "TfL",
    firstRegistrationDate: "2026-06-01",
    today,
  });
  assert.equal(mot.exempt, true);
  const input = readyInput();
  input.vehicles[0].documents = input.vehicles[0].documents.filter((doc) => doc.documentType !== "mot_certificate");
  input.vehicles[0].documents = input.vehicles[0].documents.map((doc) =>
    doc.documentType === "v5c_logbook" ? { ...doc, firstRegistrationDate: "2026-06-01" } : doc
  );
  const result = evaluateOperationalCompliance(input);
  assert.equal(result.reasons.some((reason) => reason.code === "mot_certificate_missing"), false);
});

test("unconfirmed OCR date cannot become an operational date", () => {
  assert.equal(resolveOperationalDate({ ocr: "2019-04-01" }), null);
  assert.equal(resolveOperationalDate({ confirmed: "2024-01-10", ocr: "2019-04-01" }), "2024-01-10");
});

test("unknown authority stays a review, TfL is not assumed", () => {
  const input = readyInput();
  input.documents = input.documents.map((doc) =>
    doc.documentType === "pco_licence" ? { ...doc, issuingAuthority: null } : doc
  );
  const result = evaluateOperationalCompliance(input);
  assert.equal(result.reasons.some((reason) => reason.code === "authority_needs_check"), true);
});

test("optional counterpart and hire agreement are not mandatory for current compliance", () => {
  const result = evaluateOperationalCompliance(readyInput());
  assert.equal(result.currentlyCompliant, true);
});

test("vehicle age policy on 01/01/2027 accepts 2023-2027", () => {
  const asOf = new Date("2027-01-01T12:00:00Z");
  assert.equal(isAcceptedVehicleYear(2023, asOf), true);
  assert.equal(isAcceptedVehicleYear(2027, asOf), true);
  assert.equal(isAcceptedVehicleYear(2022, asOf), false);
});

test("one fix away means exactly one remaining operational blocker", () => {
  const rows = [
    { remainingOperationalBlockers: 1, restrictionReasons: ["MOT pending"], workQueueBucket: "Admin Review Required" },
    { remainingOperationalBlockers: 5, restrictionReasons: ["a", "b", "c", "d", "e"], workQueueBucket: "Admin Review Required" },
  ] as unknown as DriverFleetStatus[];
  assert.equal(filterWorkQueueRows(rows, { quick: "one_fix" }).length, 1);
});

test("remediation restores current compliance", () => {
  const blocked = readyInput();
  blocked.vehicles[0].documents = blocked.vehicles[0].documents.map((doc) =>
    doc.documentType === "insurance_certificate" ? { ...doc, status: "pending" } : doc
  );
  assert.equal(evaluateOperationalCompliance(blocked).currentlyCompliant, false);
  assert.equal(evaluateOperationalCompliance(readyInput()).currentlyCompliant, true);
});
