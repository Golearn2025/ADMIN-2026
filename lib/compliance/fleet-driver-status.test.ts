import assert from "node:assert/strict";
import test from "node:test";
import { summarizeFleet, type DriverFleetStatus } from "./fleet-driver-status";
import { prioritizeRestrictionReasons, workQueueHref } from "./work-queue";

function row(overrides: Partial<DriverFleetStatus> = {}): DriverFleetStatus {
  return {
    driverId: "d1",
    driverCode: "VL-00001",
    accountApproved: true,
    documentsApproved: true,
    mandatoryPresent: true,
    currentlyCompliant: true,
    identityReviewed: true,
    officiallyVerified: false,
    activationReady: false,
    liveCanReceiveJobs: true,
    liveAppVehicleEligible: true,
    liveDriverEligibility: true,
    canReceiveJobsIfEnforced: true,
    autoApprovableEligibleDocs: true,
    photosOnly: false,
    photosApproved: false,
    needsPhotoUpload: true,
    needsOfficialVerification: true,
    needsAdminIntervention: false,
    needsDriverUpload: false,
    restrictedLive: false,
    restrictedIfEnforced: false,
    restrictionReasons: [],
    liveRestrictionReasons: [],
    nextAction: "Complete official verification",
    activationDistance: 20,
    remainingAdminItems: 1,
    remainingDriverItems: 0,
    remainingPhotoItems: 1,
    accountStatus: "Approved / Active",
    complianceStatus: "Compliant",
    jobEligibility: "Ready",
    assessmentAccepted: false,
    driverAuthority: "TfL",
    vehicleAuthority: "TfL",
    workQueueBucket: "Official Verification Required",
    eligibilitySource: "admin-typescript",
    ...overrides,
  };
}

test("fleet summary counts drivers, not documents", () => {
  const summary = summarizeFleet([
    row(),
    row({
      driverId: "d2",
      driverCode: "VL-00002",
      currentlyCompliant: false,
      liveCanReceiveJobs: false,
      canReceiveJobsIfEnforced: false,
      jobEligibility: "Restricted",
      complianceStatus: "Non-Compliant",
      needsAdminIntervention: true,
      needsOfficialVerification: false,
      restrictedLive: true,
      restrictedIfEnforced: true,
    }),
  ]);
  assert.equal(summary.drivers, 2);
  assert.equal(summary.currentlyCompliant, 1);
  assert.equal(summary.liveCanReceiveJobs, 1);
  assert.equal(summary.needsAdminIntervention, 1);
  assert.equal(summary.activationReady, 0);
  assert.equal(summary.officiallyVerified, 0);
});

test("work queue opens the manual legal problem before photographs", () => {
  assert.equal(
    workQueueHref({
      driverId: "driver-vl-00014",
      workQueueBucket: "Admin Review Required",
      needsAdminIntervention: true,
      needsPhotoUpload: true,
      restrictionReasons: ["The MOT operator due date cannot be calculated.", "Missing photographs: vehicle_photo_exterior_front."],
    }),
    "/documents?filter=exceptions&driver=driver-vl-00014"
  );
});

test("invalid document reasons appear before missing MOT dates", () => {
  assert.deepEqual(
    prioritizeRestrictionReasons([
      "The MOT operator due date cannot be calculated.",
      "mot certificate classification does not match the uploaded document.",
      "Official driving licence verification is outstanding.",
    ]),
    [
      "mot certificate classification does not match the uploaded document.",
      "The MOT operator due date cannot be calculated.",
      "Official driving licence verification is outstanding.",
    ]
  );
});

test("missing MOT dates appear before missing photographs", () => {
  assert.equal(
    prioritizeRestrictionReasons([
      "vehicle photo exterior front is missing.",
      "The MOT operator due date cannot be calculated.",
    ])[0],
    "The MOT operator due date cannot be calculated."
  );
});
