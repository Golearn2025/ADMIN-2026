import assert from "node:assert/strict";
import test from "node:test";
import { summarizeFleet, type DriverFleetStatus } from "./fleet-driver-status";
import {
  compareWorkQueueRows,
  fleetIdentityMatchesSearch,
  officialVerificationOnlyReady,
  prioritizeRestrictionReasons,
  remainingActionCount,
  workQueueHref,
} from "./work-queue";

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
    remainingActions: 3,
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
    remainingOfficialItems: 1,
    pendingReview: false,
    primaryProblemDocumentId: "dl-1",
    primaryProblemDocumentType: "driving_licence",
    historicalApprovalConflict: false,
    vehicleColour: "Black",
    vehicleCategory: "Business",
    accountStatus: "Approved / Active",
    complianceStatus: "Compliant",
    jobEligibility: "Ready",
    assessmentAccepted: false,
    driverAuthority: "TfL",
    vehicleAuthority: "TfL",
    workQueueBucket: "Official Verification Required",
    actionCategory: "Official verification required",
    eligibilitySource: "admin-typescript",
    lifecycleCategory: "active_ready",
    remainingOperationalBlockers: 0,
    nonBlockingProblemCount: 1,
    needsAttention: true,
    needsAttentionReasons: ["Official driving licence verification is outstanding."],
    defaultDailyQueue: false,
    internalRemediationOpen: false,
    photographsReady: true,
    commercialStandardsReady: true,
    remainingAdministrativeActions: 1,
    attentionActionOwner: "Internal Follow-up",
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
    "/documents/review?driver=driver-vl-00014&reason=The+MOT+operator+due+date+cannot+be+calculated.&documentType=v5c_logbook&field=first_registration_date"
  );
  assert.equal(
    workQueueHref({
      driverId: "driver-vl-00014",
      vehicleId: "vehicle-14",
      workQueueBucket: "Admin Review Required",
      needsAdminIntervention: true,
      restrictionReasons: ["The MOT operator due date cannot be calculated."],
      primaryProblemDocumentId: "v5c-doc-14",
      primaryProblemDocumentType: "v5c_logbook",
    }),
    "/documents/review?driver=driver-vl-00014&vehicle=vehicle-14&document=v5c-doc-14&reason=The+MOT+operator+due+date+cannot+be+calculated.&documentType=v5c_logbook&field=first_registration_date"
  );
  assert.equal(
    workQueueHref({
      driverId: "driver-vl-00095",
      vehicleId: "vehicle-95",
      workQueueBucket: "Admin Review Required",
      needsAdminIntervention: true,
      restrictionReasons: ["MOT is overdue under the operator rule since 30/12/2026."],
      primaryProblemDocumentId: "mot-doc-95",
      primaryProblemDocumentType: "mot_certificate",
    }),
    "/documents/review?driver=driver-vl-00095&vehicle=vehicle-95&document=mot-doc-95&reason=MOT+is+overdue+under+the+operator+rule+since+30%2F12%2F2026.&documentType=mot_certificate&field=test_date"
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

test("classification review names the document and opens that document", () => {
  assert.equal(
    prioritizeRestrictionReasons([
      "Administrator review is required.",
      "phv licence classification needs administrator review.",
      "Official driving licence verification is outstanding.",
      "Photographs are pending administrator approval.",
    ])[0],
    "phv licence classification needs administrator review."
  );
  assert.equal(
    prioritizeRestrictionReasons([
      "phv licence classification needs administrator review.",
      "MOT is overdue under the operator rule since 30/12/2026.",
    ])[0],
    "MOT is overdue under the operator rule since 30/12/2026."
  );
  assert.equal(
    workQueueHref({
      driverId: "driver-vl-00044",
      workQueueBucket: "Admin Review Required",
      needsAdminIntervention: true,
      restrictionReasons: ["phv licence classification needs administrator review."],
      primaryProblemDocumentId: "phv-doc-44",
      primaryProblemDocumentType: "phv_licence",
    }),
    "/documents/review?driver=driver-vl-00044&document=phv-doc-44&reason=phv+licence+classification+needs+administrator+review.&documentType=phv_licence"
  );
  assert.equal(
    workQueueHref({
      driverId: "driver-vl-00065",
      photosOnly: true,
      workQueueBucket: "Admin Review Required",
      needsAdminIntervention: true,
      restrictionReasons: ["bank statement classification needs administrator review."],
      primaryProblemDocumentId: "bank-doc-65",
      primaryProblemDocumentType: "bank_statement",
    }),
    "/documents/review?driver=driver-vl-00065&document=bank-doc-65&reason=bank+statement+classification+needs+administrator+review.&documentType=bank_statement"
  );
});

test("job-blocking MOT problems appear before official verification", () => {
  assert.equal(
    prioritizeRestrictionReasons([
      "Official driving licence verification is outstanding.",
      "MOT is overdue under the operator rule since 30/12/2026.",
    ])[0],
    "MOT is overdue under the operator rule since 30/12/2026."
  );
});

test("Ready drivers whose only outstanding item is official verification stay out of admin review", () => {
  assert.equal(
    officialVerificationOnlyReady({
      jobEligibility: "Ready",
      currentlyCompliant: true,
      needsOfficialVerification: true,
      needsAdminIntervention: false,
      needsDriverUpload: false,
      needsPhotoUpload: false,
      remainingAdminItems: 0,
      remainingDriverItems: 0,
      remainingPhotoItems: 0,
    }),
    true
  );
  assert.equal(
    officialVerificationOnlyReady({
      jobEligibility: "Ready",
      currentlyCompliant: true,
      needsOfficialVerification: true,
      remainingAdminItems: 1,
      remainingPhotoItems: 0,
    }),
    false
  );
});

test("work queue prefers live-risk drivers, then a single administrator correction", () => {
  const ready = row({
    driverCode: "VL-00025",
    jobEligibility: "Ready",
    remainingAdminItems: 0,
    remainingDriverItems: 0,
    remainingPhotoItems: 0,
    remainingOfficialItems: 1,
    activationDistance: 20,
  });
  const restricted = row({
    driverId: "d2",
    driverCode: "VL-00095",
    jobEligibility: "Restricted",
    liveCanReceiveJobs: false,
    remainingAdminItems: 1,
    remainingOfficialItems: 0,
    activationDistance: 40,
  });
  assert.ok(compareWorkQueueRows(restricted, ready) < 0);
  const liveRisk = row({
    driverId: "d3",
    driverCode: "VL-00014",
    jobEligibility: "Restricted",
    liveCanReceiveJobs: true,
    remainingAdminItems: 2,
  });
  assert.ok(compareWorkQueueRows(liveRisk, ready) < 0);
});

test("MOT exemption opens the MOT slot even when the reason mentions first registration", () => {
  assert.equal(
    workQueueHref({
      driverId: "driver-vl-00004",
      vehicleId: "vehicle-04",
      restrictionReasons: [
        "MOT currently not required. Exemption is confirmed from the applicable authority rule and first registration date.",
      ],
      primaryProblemDocumentId: "mot-doc-04",
      primaryProblemDocumentType: "mot_certificate",
    }),
    "/documents/review?driver=driver-vl-00004&vehicle=vehicle-04&document=mot-doc-04&reason=MOT+currently+not+required.+Exemption+is+confirmed+from+the+applicable+authority+rule+and+first+registration+date.&documentType=mot_certificate&field=first_registration_date&compare=mot_certificate%2Cv5c_logbook"
  );
});

test("work queue search matches name, code, phone, email and registration", () => {
  const identity = {
    driverCode: "VL-00095",
    fullName: "Queue Driver",
    phone: "07000000000",
    email: "queue@example.test",
    vehicleRegistration: "TEST95",
    vehicleMakeModel: "Toyota Prius",
  };
  assert.equal(fleetIdentityMatchesSearch(identity, "vl-00095"), true);
  assert.equal(fleetIdentityMatchesSearch(identity, "queue driver"), true);
  assert.equal(fleetIdentityMatchesSearch(identity, "07000000000"), true);
  assert.equal(fleetIdentityMatchesSearch(identity, "queue@example.test"), true);
  assert.equal(fleetIdentityMatchesSearch(identity, "test95"), true);
  assert.equal(remainingActionCount({ remainingAdminItems: 2, remainingDriverItems: 1, remainingPhotoItems: 0, remainingOfficialItems: 1 }), 4);
});

test("authority conflict opens PCO and PHV together instead of a stale MOT document", () => {
  assert.equal(
    workQueueHref({
      driverId: "driver-vl-00002",
      vehicleId: "vehicle-02",
      restrictionReasons: ["Driver or vehicle licensing authority evidence conflicts and must be verified."],
      primaryProblemDocumentId: "mot-doc-02",
      primaryProblemDocumentType: "mot_certificate",
    }),
    "/documents/review?driver=driver-vl-00002&vehicle=vehicle-02&reason=Driver+or+vehicle+licensing+authority+evidence+conflicts+and+must+be+verified.&documentType=pco_licence&field=issuing_authority&compare=pco_licence%2Cphv_licence"
  );
});

test("normalised authority mismatch opens PCO and PHV together", () => {
  assert.equal(
    workQueueHref({
      driverId: "driver-vl-00002",
      vehicleId: "vehicle-02",
      restrictionReasons: ["Driver and vehicle licensing authorities do not match after normalisation."],
      primaryProblemDocumentId: "mot-doc-02",
      primaryProblemDocumentType: "mot_certificate",
    }).includes("documentType=pco_licence"),
    true
  );
});

test("unmapped problems do not fall back to the first available document", () => {
  assert.equal(
    workQueueHref({
      driverId: "driver-vl-00099",
      restrictionReasons: ["Manual finance check is outstanding."],
      primaryProblemDocumentId: "mot-doc-99",
      primaryProblemDocumentType: "mot_certificate",
    }).includes("unmapped=1"),
    true
  );
});
