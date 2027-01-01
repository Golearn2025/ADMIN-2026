import assert from "node:assert/strict";
import test from "node:test";
import {
  attentionActionOwner,
  classifyDriverLifecycle,
  isDailyAdminDecision,
  isDefaultWorkQueueLifecycle,
  needsAttentionReasons,
  operationalBlockerCount,
} from "./driver-lifecycle";

test("approved active Ready driver is Active and Ready", () => {
  assert.equal(
    classifyDriverLifecycle({
      status: "approved",
      is_approved: true,
      is_active: true,
      jobEligibility: "Ready",
    }),
    "active_ready"
  );
});

test("approved active driver with blockers stays Active and Not Ready", () => {
  assert.equal(
    classifyDriverLifecycle({
      status: "approved",
      is_approved: true,
      is_active: true,
      jobEligibility: "Restricted",
    }),
    "active_not_ready"
  );
});

test("pending document does not move an approved driver out of Active", () => {
  assert.equal(
    classifyDriverLifecycle({
      status: "approved",
      is_approved: true,
      is_active: true,
      jobEligibility: "Restricted",
    }),
    "active_not_ready"
  );
});

test("submitted unactivated application is Pending Approval", () => {
  assert.equal(
    classifyDriverLifecycle({
      status: "pending_approval",
      is_approved: false,
      is_active: false,
      jobEligibility: "Not Eligible",
    }),
    "pending_approval"
  );
});

test("draft registration stays Incomplete even with a photo", () => {
  assert.equal(
    classifyDriverLifecycle({
      status: "draft",
      is_approved: false,
      is_active: false,
      jobEligibility: "Not Eligible",
    }),
    "incomplete"
  );
});

test("inactive and suspended stay outside the default work queue", () => {
  assert.equal(classifyDriverLifecycle({ status: "inactive", is_approved: true, is_active: false }), "inactive");
  assert.equal(classifyDriverLifecycle({ status: "approved", is_approved: true, is_active: false }), "inactive");
  assert.equal(classifyDriverLifecycle({ status: "suspended", is_approved: true, is_active: false }), "suspended");
  assert.equal(isDefaultWorkQueueLifecycle("incomplete"), false);
  assert.equal(isDefaultWorkQueueLifecycle("inactive"), false);
  assert.equal(isDefaultWorkQueueLifecycle("active_not_ready"), true);
  assert.equal(isDefaultWorkQueueLifecycle("pending_approval"), true);
});

test("one remaining operational blocker ignores official and audit notes", () => {
  assert.equal(
    operationalBlockerCount(
      [
        "MOT certificate is pending review.",
        "Official driving licence verification is outstanding.",
        "MOT currently not required. Exemption is confirmed from the applicable authority rule and first registration date.",
      ],
      ["mot_certificate_pending", "official_licence_verification_outstanding", "mot_slot_irrelevant"]
    ),
    1
  );
});

test("Needs Attention ignores assessment, MOT exempt and official notes", () => {
  const reasons = needsAttentionReasons({
    restrictionReasons: [
      "Professional assessment is outstanding.",
      "MOT currently not required. Exemption is confirmed from the applicable authority rule and first registration date.",
      "Official driving licence verification is outstanding.",
      "The MOT result is not a confirmed pass.",
    ],
    restrictionReasonCodes: [
      "assessment_incomplete",
      "mot_slot_irrelevant",
      "official_licence_verification_outstanding",
      "mot_result_unknown",
    ],
    remainingOfficialItems: 1,
    internalRemediationOpen: true,
    remainingAdminItems: 1,
    actionOwner: "Admin Action Required",
  });
  assert.equal(reasons.includes("The MOT result is not a confirmed pass."), true);
  assert.equal(reasons.some((reason) => reason.toLowerCase().includes("assessment")), false);
  assert.equal(reasons.some((reason) => reason.toLowerCase().includes("currently not required")), false);
});

test("Daily Admin Decisions require an administrator action on active or pending drivers", () => {
  assert.equal(
    isDailyAdminDecision({ lifecycleCategory: "active_not_ready", actionOwner: "Admin Action Required" }),
    true
  );
  assert.equal(
    isDailyAdminDecision({ lifecycleCategory: "incomplete", actionOwner: "Admin Action Required" }),
    false
  );
  assert.equal(
    attentionActionOwner({
      lifecycleCategory: "active_ready",
      remainingOfficialItems: 1,
      jobEligibility: "Ready",
    }),
    "Internal Follow-up"
  );
});
