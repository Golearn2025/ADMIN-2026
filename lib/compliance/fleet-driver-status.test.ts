import assert from "node:assert/strict";
import test from "node:test";
import { summarizeFleet, type DriverFleetStatus } from "./fleet-driver-status";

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
