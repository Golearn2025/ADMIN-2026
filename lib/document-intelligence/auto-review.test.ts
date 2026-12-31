import assert from "node:assert/strict";
import test from "node:test";
import { decideDocumentAutoReview } from "./auto-review";

const today = "2026-12-26";

test("auto-approves a clear future driving licence that matches the known number", () => {
  const decision = decideDocumentAutoReview({
    documentType: "driving_licence",
    status: "pending",
    confidence: 0.96,
    today,
    knownLicenceNumber: "SMITH901015AB9CD",
    knownSurname: "Smith",
    extracted: {
      licence_number: "SMITH 901015 AB9CD",
      surname: "SMITH",
      expiry_date: "2030-01-15",
    },
  });
  assert.equal(decision.action, "approve");
  assert.equal(decision.expiryDate, "2030-01-15");
});

test("leaves an expired or unreadable document for manual review", () => {
  const expired = decideDocumentAutoReview({
    documentType: "pco_licence",
    status: "pending",
    confidence: 0.99,
    today,
    extracted: { licence_number: "123456", expiry_date: "2026-12-01" },
  });
  const unread = decideDocumentAutoReview({
    documentType: "pco_licence",
    status: "pending",
    confidence: 0.99,
    today,
    extracted: { licence_number: "123456" },
  });
  assert.equal(expired.action, "manual");
  assert.equal(unread.action, "manual");
});

test("does not auto-approve a vehicle document for a different registration", () => {
  const decision = decideDocumentAutoReview({
    documentType: "phv_licence",
    status: "pending",
    confidence: 0.97,
    today,
    vehiclePlate: "AB12 CDE",
    extracted: {
      licence_number: "PHV-1",
      vehicle_registration: "ZZ99 ZZZ",
      expiry_date: "2027-06-01",
    },
  });
  assert.equal(decision.action, "manual");
});

test("uses the earlier MOT operator date instead of certificate expiry alone", () => {
  const decision = decideDocumentAutoReview({
    documentType: "mot_certificate",
    status: "pending",
    confidence: 0.99,
    today,
    vehiclePlate: "AB12CDE",
    driverAuthority: "TfL",
    firstRegistrationDate: "2020-01-10",
    extracted: {
      vehicle_registration: "AB12 CDE",
      test_date: "2026-05-01",
      expiry_date: "2027-04-30",
    },
  });
  assert.equal(decision.action, "manual");
  assert.match(decision.reason, /cannot be calculated|grant date|operator rule/);
});

test("approves a TfL MOT that is still inside the six-month operator rule", () => {
  const decision = decideDocumentAutoReview({
    documentType: "mot_certificate",
    status: "pending",
    confidence: 0.99,
    today,
    vehiclePlate: "AB12CDE",
    driverAuthority: "Transport for London",
    firstRegistrationDate: "2020-01-10",
    licenceGrantDate: "2024-01-10",
    extracted: {
      vehicle_registration: "AB12CDE",
      test_date: "2026-10-01",
      expiry_date: "2027-09-30",
    },
  });
  assert.equal(decision.action, "approve");
});

test("skips documents that have no expiry review rule", () => {
  const decision = decideDocumentAutoReview({
    documentType: "v5c_logbook",
    status: "pending",
    confidence: 0.99,
    today,
    extracted: { vehicle_registration: "AB12CDE" },
  });
  assert.equal(decision.action, "skip");
});
