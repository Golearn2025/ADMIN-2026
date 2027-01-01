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

test("emergency rollback can still use the live production rule", () => {
  const source = readFileSync(new URL("./evaluate.ts", import.meta.url), "utf8");
  assert.match(source, /if \(!isEligibilityEnforcementEnabled\(\)\) \{\s*return liveProductionDecision/);
  assert.match(source, /can_receive_jobs/);
  assert.doesNotMatch(source, /if \(!isEligibilityEnforcementEnabled\(\)\) \{\s*return unifiedAdminDecision/);
});

test("Phase 6F enforcement SQL gates accept, offers and trip start with the central engine", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20270101110000_phase6f_enforcement.sql", import.meta.url), "utf8");
  assert.match(sql, /driver_job_eligibility/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public.driver_accept_job/);
  assert.match(sql, /CREATE OR REPLACE VIEW public.driver_job_offers_v2/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public.driver_update_job_status/);
  const correctness = readFileSync(new URL("../../supabase/migrations/20270101100000_phase6f_lifecycle_ocr_mot.sql", import.meta.url), "utf8");
  assert.match(correctness, /MOT_RESULT_UNKNOWN/);
  assert.match(correctness, /VEHICLE_PHOTOS_UNAPPROVED/);
  assert.doesNotMatch(correctness, /ocr_extracted', p_key/);
});
