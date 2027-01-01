import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { decideUnifiedEligibility } from "@/lib/eligibility/unified-decision";
import { evaluateOperationalCompliance, type OperationalDriverInput } from "@/lib/compliance/operational-engine";
import { resolveMotOperatorDue } from "@/lib/compliance/mot-due";
import { commercialStandardsReady, decideLegalComplianceStatus, hasValidProfilePhotoFile, motReviewStatusLabel } from "@/lib/eligibility/compliance-layers";
import { vehicleMatchesBooking, vehicleMatchesCommercialCatalogue } from "@/lib/eligibility/model-compatibility";
import { normalizeLicenceAuthority } from "@/lib/document-intelligence/authority";
import { decideBookingEligibilitySafety, isLegalJobBlocker } from "@/lib/eligibility/booking-lifecycle";
import { driverCanQueryEligibility, resolveAcceptingDriverId } from "@/lib/eligibility/rpc-identity";
import { jobEligibilityAllowsJobs } from "@/lib/eligibility/unified-decision";

const today = "2027-01-01";

function readyInput(): OperationalDriverInput {
  return {
    driverId: "d-ready",
    accountStatus: "approved",
    firstName: "Test",
    lastName: "Driver",
    email: "ready@example.test",
    phone: "07000000000",
    dateOfBirth: "1990-10-15",
    address: "1 High Street",
    postcode: "SW1A 1AA",
    profilePhotoApproved: true,
    assessmentAccepted: false,
    today,
    documents: [
      { documentType: "driving_licence", status: "approved", expiryDate: "2030-10-15", fileUrl: "x" },
      { documentType: "pco_licence", status: "approved", expiryDate: "2027-12-01", fileUrl: "x", issuingAuthority: "TfL" },
      { documentType: "proof_of_address", status: "approved", expiryDate: null, fileUrl: "x" },
      { documentType: "bank_statement", status: "approved", expiryDate: null, fileUrl: "x" },
    ],
    vehicles: [
      {
        vehicleId: "v1",
        year: 2024,
        plate: "AB12CDE",
        documents: [
          { documentType: "phv_licence", status: "approved", expiryDate: "2027-12-01", fileUrl: "x", issuingAuthority: "TfL", licenceGrantDate: "2026-10-01" },
          { documentType: "insurance_certificate", status: "approved", expiryDate: "2027-12-01", fileUrl: "x", hireAndReward: "yes" },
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

function decisionFrom(input: OperationalDriverInput, photographsReady = true) {
  const evaluated = evaluateOperationalCompliance(input);
  return decideUnifiedEligibility({
    accountStatus: "approved",
    isActive: true,
    isApproved: true,
    currentlyCompliant: evaluated.currentlyCompliant,
    activationReady: evaluated.eligibleForActivation,
    pendingReview: evaluated.reasons.some((reason) =>
      ["mot_result_unknown", "mot_needs_date_check", "authority_needs_check", "insurance_hire_and_reward_unconfirmed"].includes(reason.code)
    ),
    invalidFailure: evaluated.reasons.some((reason) =>
      reason.code.endsWith("_missing") || reason.code.endsWith("_expired") || reason.code === "mot_failed" || reason.code === "authority_mismatch"
    ),
    restrictionReasons: evaluated.reasons.map((reason) => reason.message),
    photographsReady,
  });
}

test("fully eligible isolated driver is legally compliant and can be Ready", () => {
  const input = readyInput();
  const evaluated = evaluateOperationalCompliance(input);
  assert.equal(evaluated.currentlyCompliant, true);
  const decision = decisionFrom(input, true);
  assert.equal(decision.complianceStatus, "Compliant");
  assert.equal(decision.jobEligibility, "Ready");
});

test("confirmed MOT PASS is required when MOT is required", () => {
  const input = readyInput();
  input.vehicles[0].documents = input.vehicles[0].documents.map((doc) =>
    doc.documentType === "mot_certificate" ? { ...doc, testResult: "PASS" } : doc
  );
  assert.equal(evaluateOperationalCompliance(input).currentlyCompliant, true);
});

test("MOT exempt does not require a MOT upload", () => {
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

test("expired MOT blocks legal compliance", () => {
  const input = readyInput();
  input.vehicles[0].documents = input.vehicles[0].documents.map((doc) =>
    doc.documentType === "mot_certificate" ? { ...doc, testDate: "2025-01-01", expiryDate: "2026-01-01" } : doc
  );
  assert.equal(evaluateOperationalCompliance(input).currentlyCompliant, false);
});

test("expired insurance is Non-Compliant and is not a photograph message", () => {
  const input = readyInput();
  input.vehicles[0].documents = input.vehicles[0].documents.map((doc) =>
    doc.documentType === "insurance_certificate" ? { ...doc, expiryDate: "2026-01-01" } : doc
  );
  const result = evaluateOperationalCompliance(input);
  assert.equal(result.currentlyCompliant, false);
  assert.equal(result.reasons.some((reason) => reason.code === "insurance_certificate_expired"), true);
  const decision = decisionFrom(input, true);
  assert.equal(decision.complianceStatus, "Non-Compliant");
});

test("incompatible authority is a legal blocker", () => {
  const input = readyInput();
  input.vehicles[0].documents = input.vehicles[0].documents.map((doc) =>
    doc.documentType === "phv_licence" ? { ...doc, issuingAuthority: "Hertsmere" } : doc
  );
  const result = evaluateOperationalCompliance(input);
  assert.equal(result.reasons.some((reason) => reason.code === "authority_mismatch"), true);
});

test("missing commercial photographs do not make legal compliance look like expired insurance", () => {
  const input = readyInput();
  input.vehicles[0].documents = input.vehicles[0].documents.filter((doc) => !doc.documentType.startsWith("vehicle_photo_"));
  const evaluated = evaluateOperationalCompliance(input);
  assert.equal(evaluated.currentlyCompliant, true);
  const decision = decisionFrom(input, false);
  assert.equal(decision.complianceStatus, "Compliant");
  assert.equal(decision.jobEligibility, "Restricted");
  assert.equal(evaluated.reasons.some((reason) => reason.message.toLowerCase().includes("insurance is expired")), false);
});

test("historically approved MOT without confirmed PASS stays Needs Review", () => {
  assert.equal(
    motReviewStatusLabel({
      fileUrl: "mot.jpg",
      status: "approved",
      testResultConfirmed: false,
      testResult: "PASS",
    }),
    "Needs Review"
  );
  const input = readyInput();
  input.vehicles[0].documents = input.vehicles[0].documents.map((doc) =>
    doc.documentType === "mot_certificate" ? { ...doc, status: "approved", testResult: null } : doc
  );
  const result = evaluateOperationalCompliance(input);
  assert.equal(result.reasons.some((reason) => reason.code === "mot_result_unknown"), true);
  assert.equal(
    decideLegalComplianceStatus({ currentlyCompliant: false, pendingReview: true, invalidFailure: false }),
    "Needs Review"
  );
});

test("unreadable two-word authority text stays unclear and is not a confirmed mismatch", () => {
  assert.equal(normalizeLicenceAuthority("LARA VI"), "unclear");
  const sql = readFileSync(new URL("../../supabase/migrations/20270101140000_phase6f_rc_ssot_lifecycle_rpc.sql", import.meta.url), "utf8");
  assert.match(sql, /council\|borough\|district\|licensing\|authority/);
  assert.doesNotMatch(sql, /array_length\(regexp_split_to_array/);
});

test("a driver with two vehicles can be Ready on the compliant vehicle", () => {
  const input = readyInput();
  input.vehicles.push({
    vehicleId: "v2",
    year: 2024,
    plate: "XY98ZAB",
    documents: [{ documentType: "phv_licence", status: "expired", expiryDate: "2025-01-01", fileUrl: "x", issuingAuthority: "TfL" }],
  });
  const result = evaluateOperationalCompliance(input);
  assert.equal(result.currentlyCompliant, true);
});

test("remediating the last operational blocker can restore Ready", () => {
  const blocked = readyInput();
  blocked.vehicles[0].documents = blocked.vehicles[0].documents.map((doc) =>
    doc.documentType === "mot_certificate" ? { ...doc, testResult: null } : doc
  );
  assert.equal(decisionFrom(blocked, true).jobEligibility, "Restricted");
  assert.equal(decisionFrom(readyInput(), true).jobEligibility, "Ready");
});

test("Ready status updates immediately in the unified decision", () => {
  const first = decisionFrom(readyInput(), true);
  assert.equal(first.jobEligibility, "Ready");
  const blocked = readyInput();
  blocked.profilePhotoApproved = false;
  assert.equal(decisionFrom(blocked, false).jobEligibility, "Restricted");
});

test("booking lifecycle blocks offer and accept when not eligible", () => {
  const decision = decideBookingEligibilitySafety({
    status: "PENDING",
    jobEligible: false,
    legalBlocker: true,
    commercialBlocker: false,
  });
  assert.equal(decision.allowOffer, false);
  assert.equal(decision.allowAccept, false);
});

test("legal blocker before pickup prevents start and escalates dispatch", () => {
  const decision = decideBookingEligibilitySafety({
    status: "ARRIVED",
    jobEligible: false,
    legalBlocker: true,
    commercialBlocker: false,
  });
  assert.equal(decision.allowStart, false);
  assert.equal(decision.escalateDispatch, true);
});

test("after pickup a legal issue does not block completion and does not authorise an illegal trip", () => {
  const decision = decideBookingEligibilitySafety({
    status: "ONBOARD",
    jobEligible: false,
    legalBlocker: true,
    commercialBlocker: false,
  });
  assert.equal(decision.allowStatusUpdate, true);
  assert.equal(decision.openIncident, true);
  assert.match(decision.blockReason || "", /not automatically authorised/i);
});

test("photograph issues are commercial, insurance expiry is legal", () => {
  assert.equal(isLegalJobBlocker({ code: "VEHICLE_PHOTOS_UNAPPROVED", message: "The four mandatory vehicle photographs are not approved." }), false);
  assert.equal(isLegalJobBlocker({ code: "INSURANCE_EXPIRED", message: "Insurance is expired." }), true);
});

test("unauthenticated accept cannot use another driver id", () => {
  const denied = resolveAcceptingDriverId({
    authDriverId: null,
    requestedDriverId: "driver-b",
    jwtRole: "anon",
  });
  assert.equal(denied.driverId, null);
  const spoof = resolveAcceptingDriverId({
    authDriverId: "driver-a",
    requestedDriverId: "driver-b",
    jwtRole: "authenticated",
  });
  assert.equal(spoof.driverId, null);
  const self = resolveAcceptingDriverId({
    authDriverId: "driver-a",
    requestedDriverId: "driver-a",
    jwtRole: "authenticated",
  });
  assert.equal(self.driverId, "driver-a");
});

test("a driver cannot read another driver's eligibility", () => {
  assert.equal(
    driverCanQueryEligibility({ jwtRole: "authenticated", authDriverId: "driver-a", requestedDriverId: "driver-b" }),
    false
  );
  assert.equal(
    driverCanQueryEligibility({ jwtRole: "service_role", authDriverId: null, requestedDriverId: "driver-b" }),
    true
  );
  assert.equal(
    driverCanQueryEligibility({ jwtRole: "authenticated", authDriverId: null, requestedDriverId: "driver-b" }),
    false
  );
  assert.equal(
    driverCanQueryEligibility({ jwtRole: "anon", authDriverId: null, requestedDriverId: "driver-b" }),
    false
  );
});

test("Driver App compatibility keeps the two-argument accept signature", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20270101140000_phase6f_rc_ssot_lifecycle_rpc.sql", import.meta.url), "utf8");
  assert.match(sql, /CREATE OR REPLACE FUNCTION public.driver_accept_job\(p_leg_id uuid, p_driver_id uuid DEFAULT NULL::uuid\)/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public.driver_update_job_status\(p_leg_id uuid, p_status text\)/);
  assert.match(sql, /Authenticated driver identity is required/);
  assert.match(sql, /assigned_vehicle_id = chosen_vehicle/);
  assert.doesNotMatch(sql, /ELSIF p_driver_id IS NOT NULL THEN\n    driver_id := p_driver_id;/);
  const app = readFileSync("/Users/kkk/CascadeProjects/Vantage-Lane-App-Driver/src/features/jobs/services/jobs-queries.ts", "utf8");
  assert.match(app, /driver_accept_job/);
  assert.match(app, /p_leg_id/);
});

test("Job Eligibility is never inferred from a live can_receive_jobs flag when a label exists", () => {
  assert.equal(jobEligibilityAllowsJobs("Restricted", true), false);
  assert.equal(jobEligibilityAllowsJobs("Ready", false), true);
});

test("RC SQL is local only and includes rollback", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20270101140000_phase6f_rc_ssot_lifecycle_rpc.sql", import.meta.url), "utf8");
  const rollback = readFileSync(
    new URL("../../supabase/migrations/rollback/20270101140000_phase6f_rc_ssot_lifecycle_rpc_rollback.sql", import.meta.url),
    "utf8"
  );
  assert.match(sql, /Do not apply to production/);
  assert.match(sql, /commercial_standards_ready/);
  assert.match(sql, /v_scheduled_at/);
  assert.doesNotMatch(sql, /&& tstzrange\(scheduled_at, scheduled_at/);
  assert.match(sql, /booking_leg_status_transition_allowed/);
  assert.match(sql, /FOR UPDATE/);
  assert.match(sql, /PERFORM 1\s+FROM booking_legs\s+WHERE id = p_leg_id\s+FOR UPDATE;/);
  assert.match(sql, /ARRIVED' AND upper\(p_to\) = 'ONBOARD'/);
  assert.doesNotMatch(sql, /LIKE '%photo%'/);
  assert.match(rollback, /CREATE OR REPLACE FUNCTION public.driver_job_eligibility/);
  assert.match(rollback, /v_scheduled_at/);
  assert.doesNotMatch(rollback, /&& tstzrange\(scheduled_at, scheduled_at/);
  assert.doesNotMatch(rollback, /DROP TABLE IF EXISTS public\.job_eligibility_incidents/);
  assert.doesNotMatch(rollback, /TO PUBLIC, anon/);
  assert.doesNotMatch(rollback, /ELSIF p_driver_id IS NOT NULL THEN/);
  assert.match(rollback, /Authenticated driver identity is required/);
  assert.match(rollback, /Operational incident history is preserved/);
  assert.match(rollback, /Driver eligibility can only be read for the authenticated driver/);
  assert.match(rollback, /booking_leg_status_transition_allowed/);
  assert.match(rollback, /PERFORM 1\s+FROM booking_legs\s+WHERE id = p_leg_id\s+FOR UPDATE;/);
  assert.doesNotMatch(sql, /p_leg_id::text/);
  assert.doesNotMatch(sql, /booking_leg_id::text/);
  assert.doesNotMatch(sql, /current_user IN \('postgres', 'service_role'\)/);
  assert.match(sql, /jwt_role = 'service_role'/);
  assert.match(sql, /staff_id := auth\.uid\(\)/);
  assert.doesNotMatch(rollback, /p_leg_id::text/);
  assert.doesNotMatch(rollback, /booking_leg_id::text/);
});

test("vehicle year outside policy stays legally compliant and commercially blocked", () => {
  const input = readyInput();
  input.vehicles[0].year = 2022;
  const evaluated = evaluateOperationalCompliance(input);
  assert.equal(evaluated.currentlyCompliant, true);
  assert.equal(evaluated.reasons.some((reason) => reason.code === "vehicle_year_policy"), true);
  const decision = decideUnifiedEligibility({
    accountStatus: "approved",
    isActive: true,
    isApproved: true,
    currentlyCompliant: evaluated.currentlyCompliant,
    activationReady: evaluated.eligibleForActivation,
    pendingReview: false,
    restrictionReasons: evaluated.reasons.map((reason) => reason.message),
    photographsReady: true,
    commercialStandardsReady: false,
  });
  assert.equal(decision.complianceStatus, "Compliant");
  assert.equal(decision.jobEligibility, "Restricted");
});

test("missing vehicle year does not pass the commercial age policy", () => {
  const input = readyInput();
  input.vehicles[0].year = null;
  const evaluated = evaluateOperationalCompliance(input);
  assert.equal(evaluated.currentlyCompliant, true);
  assert.equal(evaluated.reasons.some((reason) => reason.code === "vehicle_year_policy"), true);
  assert.equal(evaluated.eligibleForActivation, false);
});

test("approved profile photo without a valid file does not satisfy commercial Ready", () => {
  assert.equal(
    commercialStandardsReady({
      photographsReady: true,
      profilePhotoApproved: true,
      profilePhotoFileValid: false,
      vehicleYearAccepted: true,
      bookingVehicleAccepted: true,
    }),
    false
  );
  assert.equal(hasValidProfilePhotoFile(""), false);
  assert.equal(hasValidProfilePhotoFile("https://example.test/photo.jpg"), true);
});

test("commercial catalogue is required even without a booking leg", () => {
  assert.equal(vehicleMatchesCommercialCatalogue({ modelId: "mercedes-e-class", categoryId: "executive" }), true);
  assert.equal(vehicleMatchesCommercialCatalogue({ modelId: "mercedes-e-class", categoryId: "luxury" }), false);
  assert.equal(vehicleMatchesCommercialCatalogue({ modelId: null, categoryId: "executive" }), false);
  assert.equal(
    vehicleMatchesBooking({
      requestedModelId: null,
      requestedCategoryId: null,
      vehicleModelId: "unknown-model",
      vehicleCategoryId: "executive",
    }),
    false
  );
  const sql = readFileSync(new URL("../../supabase/migrations/20270101140000_phase6f_rc_ssot_lifecycle_rpc.sql", import.meta.url), "utf8");
  assert.match(sql, /vehicle_matches_commercial_catalogue/);
  assert.match(sql, /year_ok := vehicle_row.year IS NOT NULL AND public.vehicle_year_is_accepted/);
  assert.match(sql, /has_valid_profile_photo_file/);
  assert.match(sql, /assigned_vehicle_id = chosen_vehicle/);
  assert.match(sql, /resolve_job_eligibility_incident/);
});

