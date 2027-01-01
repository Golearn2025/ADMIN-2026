import assert from "node:assert/strict";
import test from "node:test";
import { decideUnifiedEligibility } from "./unified-decision";
import { modelsAreCompatible, vehicleMatchesBooking } from "./model-compatibility";

test("approved active account is not automatically Ready", () => {
  const decision = decideUnifiedEligibility({
    accountStatus: "approved",
    isActive: true,
    isApproved: true,
    currentlyCompliant: false,
    activationReady: false,
    pendingReview: false,
    restrictionReasons: ["MOT is overdue under the operator rule."],
  });
  assert.equal(decision.accountStatus, "Approved / Active");
  assert.equal(decision.jobEligibility, "Restricted");
  assert.equal(decision.complianceStatus, "Non-Compliant");
});

test("Ready requires approved active account and current compliance", () => {
  const decision = decideUnifiedEligibility({
    accountStatus: "approved",
    isActive: true,
    isApproved: true,
    currentlyCompliant: true,
    activationReady: false,
    pendingReview: false,
    restrictionReasons: [],
  });
  assert.equal(decision.jobEligibility, "Ready");
  assert.equal(decision.complianceStatus, "Compliant");
  assert.equal(decision.activationReady, false);
});

test("suspended accounts stay Not Eligible even when documents are compliant", () => {
  const decision = decideUnifiedEligibility({
    accountStatus: "suspended",
    isActive: false,
    isApproved: true,
    currentlyCompliant: true,
    activationReady: true,
    pendingReview: false,
    restrictionReasons: [],
  });
  assert.equal(decision.accountStatus, "Suspended");
  assert.equal(decision.jobEligibility, "Not Eligible");
});

test("Ready is never inferred from a live can_receive_jobs flag", () => {
  const decision = decideUnifiedEligibility({
    accountStatus: "approved",
    isActive: true,
    isApproved: true,
    currentlyCompliant: false,
    activationReady: false,
    pendingReview: true,
    restrictionReasons: ["driving licence is pending review."],
  });
  assert.equal(decision.jobEligibility, "Restricted");
  assert.equal(decision.complianceStatus, "Needs Review");
});

test("approved historically complete documents can still be Restricted", () => {
  const decision = decideUnifiedEligibility({
    accountStatus: "approved",
    isActive: true,
    isApproved: true,
    currentlyCompliant: false,
    activationReady: false,
    pendingReview: true,
    invalidFailure: true,
    restrictionReasons: ["mot certificate classification does not match the uploaded document."],
  });
  assert.equal(decision.accountStatus, "Approved / Active");
  assert.equal(decision.complianceStatus, "Non-Compliant");
  assert.equal(decision.jobEligibility, "Restricted");
});

test("missing MOT dates require review and do not count as an invalid document", () => {
  const decision = decideUnifiedEligibility({
    accountStatus: "approved",
    isActive: true,
    isApproved: true,
    currentlyCompliant: false,
    activationReady: false,
    pendingReview: true,
    invalidFailure: false,
    restrictionReasons: ["The MOT operator due date cannot be calculated."],
  });
  assert.equal(decision.complianceStatus, "Needs Review");
  assert.equal(decision.jobEligibility, "Restricted");
});

test("Ready also requires commercial standards including vehicle year policy", () => {
  const decision = decideUnifiedEligibility({
    accountStatus: "approved",
    isActive: true,
    isApproved: true,
    currentlyCompliant: true,
    activationReady: false,
    pendingReview: false,
    photographsReady: true,
    commercialStandardsReady: false,
    restrictionReasons: ["Vehicle year is outside the accepted age policy."],
  });
  assert.equal(decision.jobEligibility, "Restricted");
  assert.equal(decision.complianceStatus, "Compliant");
});

test("Ready also requires approved mandatory photographs", () => {
  const decision = decideUnifiedEligibility({
    accountStatus: "approved",
    isActive: true,
    isApproved: true,
    currentlyCompliant: true,
    activationReady: false,
    pendingReview: false,
    photographsReady: false,
    restrictionReasons: ["Photographs are pending administrator approval."],
  });
  assert.equal(decision.jobEligibility, "Restricted");
  assert.equal(decision.complianceStatus, "Compliant");
});

test("BMW 7 Series bookings accept BMW i7 and reject Mercedes S-Class", () => {
  assert.equal(modelsAreCompatible("bmw-7-series", "bmw-i7"), true);
  assert.equal(modelsAreCompatible("bmw-7-series", "mercedes-s-class"), false);
  assert.equal(
    vehicleMatchesBooking({
      requestedModelId: null,
      requestedCategoryId: "luxury",
      vehicleModelId: "bmw-i7",
      vehicleCategoryId: "luxury",
    }),
    true
  );
  assert.equal(
    vehicleMatchesBooking({
      requestedModelId: null,
      requestedCategoryId: null,
      vehicleModelId: "not-in-catalogue",
      vehicleCategoryId: "luxury",
    }),
    false
  );
});
