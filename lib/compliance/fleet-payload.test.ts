import assert from "node:assert/strict";
import test from "node:test";
import { compactFleetApiPayload, filterWorkQueueRows, paginateRows, toIndividualDriverStatus } from "./fleet-payload";
import type { DriverFleetStatus } from "./fleet-driver-status";

function row(overrides: Partial<DriverFleetStatus> = {}): DriverFleetStatus {
  return {
    driverId: "d1",
    driverCode: "VL-00001",
    fullName: "Queue Driver",
    phone: "07000000000",
    email: "queue@example.test",
    profilePhotoUrl: null,
    vehicleId: "v1",
    vehicleMake: "Toyota",
    vehicleModel: "Prius",
    vehicleMakeModel: "Toyota Prius",
    vehicleYear: 2024,
    vehicleRegistration: "TEST",
    remainingActions: 1,
    documentsMandatoryValid: 8,
    documentsMandatoryApplicable: 8,
    documentsPhotoValid: 4,
    documentsPhotoRequired: 4,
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
    autoApprovableEligibleDocs: false,
    photosOnly: false,
    photosApproved: true,
    needsPhotoUpload: false,
    needsOfficialVerification: true,
    needsAdminIntervention: true,
    needsDriverUpload: false,
    restrictedLive: false,
    restrictedIfEnforced: false,
    restrictionReasons: ["Driver or vehicle licensing authority evidence conflicts and must be verified."],
    liveRestrictionReasons: [],
    nextAction: "Administrator review",
    activationDistance: 40,
    remainingAdminItems: 1,
    remainingDriverItems: 0,
    remainingPhotoItems: 0,
    remainingOfficialItems: 1,
    pendingReview: true,
    primaryProblemDocumentId: "pco-1",
    primaryProblemDocumentType: "pco_licence",
    historicalApprovalConflict: false,
    vehicleColour: "Black",
    vehicleCategory: "Business",
    accountStatus: "Approved / Active",
    complianceStatus: "Needs Review",
    jobEligibility: "Restricted",
    assessmentAccepted: true,
    driverAuthority: "TfL",
    vehicleAuthority: "TfL",
    workQueueBucket: "Admin Review Required",
    actionCategory: "Administrator decision required",
    eligibilitySource: "admin_fleet_eligibility_v1",
    ...overrides,
  };
}

test("work queue payload is compact and paginated", () => {
  const drivers = Array.from({ length: 30 }, (_, index) =>
    row({ driverId: `d${index}`, driverCode: `VL-${String(index).padStart(5, "0")}` })
  );
  const payload = compactFleetApiPayload({
    source: "admin_fleet_eligibility_v1",
    summary: {
      drivers: 30,
      mandatoryPresent: 30,
      currentlyCompliant: 30,
      autoApprovableEligibleDocs: 0,
      photosOnly: 0,
      needsPhotoUpload: 0,
      needsOfficialVerification: 30,
      needsAdminIntervention: 30,
      needsDriverUpload: 0,
      activationReady: 0,
      liveCanReceiveJobs: 30,
      liveAppVehicleEligible: 30,
      liveDriverEligibility: 30,
      canReceiveJobsIfEnforced: 0,
      restrictedLive: 0,
      accountApproved: 30,
      documentsApproved: 30,
      identityReviewed: 30,
      officiallyVerified: 0,
      jobReady: 0,
      jobRestricted: 30,
      jobNotEligible: 0,
      compliant: 0,
      needsReview: 30,
      nonCompliant: 0,
      adminReviewExclusive: 30,
      driverActionExclusive: 0,
      officialVerificationExclusive: 0,
      remainingAdminItems: 30,
      remainingDriverItems: 0,
      remainingPhotoItems: 0,
      remainingOfficialItems: 30,
      systemIssues: 0,
      administratorDecisionRequired: 30,
      driverUploadRequired: 0,
      officialVerificationRequired: 0,
      technicalOcrIssue: 0,
      informationalOnly: 0,
      noActionRequired: 0,
    },
    drivers,
    page: 1,
    pageSize: 25,
    filters: { bucket: "Admin Review Required" },
  });
  assert.equal("drivers" in payload, false);
  assert.equal("groups" in payload, false);
  assert.equal(payload.queue?.length, 25);
  assert.equal(payload.total, 30);
  assert.equal(paginateRows(drivers, 2, 25).rows.length, 5);
  assert.equal(filterWorkQueueRows(drivers, { quick: "authority" }).length, 30);
  const individual = toIndividualDriverStatus(row());
  assert.equal(individual.documentsApproved, true);
  assert.equal(individual.vehicleColour, "Black");
  assert.equal(individual.liveRestrictionReasons.length, 0);
});
