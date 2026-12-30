import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { firstBlockingReason } from "./evaluate";
import { ELIGIBILITY_REASON_LABELS } from "./types";

test("eligibility reason codes stay stable and human readable", () => {
  assert.equal(ELIGIBILITY_REASON_LABELS.DRIVER_NOT_APPROVED, "Driver is not approved.");
  assert.equal(ELIGIBILITY_REASON_LABELS.MOT_OPERATOR_DUE_EXPIRED.includes("MOT"), true);
  assert.equal(
    firstBlockingReason({
      ok: false,
      blocking: true,
      reasons: [
        { code: "INSURANCE_COVER_UNVERIFIED", severity: "review", message: "review" },
        { code: "EXPIRED_REQUIRED_DOCUMENTS", severity: "block", message: "A required document has expired." },
      ],
    }),
    "A required document has expired."
  );
});

test("production job access stays on the live rule until enforcement is authorised", () => {
  const source = readFileSync(new URL("./evaluate.ts", import.meta.url), "utf8");
  assert.match(source, /if \(!isEligibilityEnforcementEnabled\(\)\) \{\s*return liveProductionDecision/);
  assert.match(source, /can_receive_jobs/);
  assert.doesNotMatch(source, /if \(!isEligibilityEnforcementEnabled\(\)\) \{\s*return unifiedAdminDecision/);
});

test("additive Phase 6 SQL publishes the central engine without changing live dispatch", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20261230120000_phase6_unified_eligibility_v1.sql", import.meta.url), "utf8");
  assert.match(sql, /admin_fleet_eligibility_v1/);
  assert.match(sql, /driver_job_eligibility/);
  assert.match(sql, /enforcement_enabled/);
  assert.doesNotMatch(sql, /CREATE OR REPLACE FUNCTION public.driver_accept_job/);
  assert.doesNotMatch(sql, /CREATE OR REPLACE VIEW public.driver_job_offers_v2/);
  const enforcement = readFileSync(new URL("../../supabase/migrations/20261230180000_phase6_enforcement_unapplied.sql", import.meta.url), "utf8");
  assert.match(enforcement, /DO NOT APPLY/);
});
