import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { classifyBlocker, isCommercialBlocker, isLegalBlocker } from "./blocker-catalog";

test("booking conflict is operational, not legal", () => {
  const classified = classifyBlocker("BOOKING_CONFLICT");
  assert.equal(classified.category, "OPERATIONAL");
  assert.equal(classified.blocksAcceptance, true);
  assert.equal(isLegalBlocker("BOOKING_CONFLICT"), false);
});

test("vehicle year policy is commercial", () => {
  const classified = classifyBlocker("vehicle_year_policy");
  assert.equal(classified.category, "COMMERCIAL");
  assert.equal(classified.blocksReady, true);
});

test("photographs are commercial standards", () => {
  assert.equal(classifyBlocker("VEHICLE_PHOTOS_UNAPPROVED").category, "COMMERCIAL");
  assert.equal(classifyBlocker("PROFILE_PHOTO_UNAPPROVED").category, "COMMERCIAL");
  assert.equal(isCommercialBlocker("vehicle_photo_exterior_front_unapproved"), true);
  assert.equal(classifyBlocker("vehicle_photo_interior_rear_missing").category, "COMMERCIAL");
});

test("MOT exempt is informational", () => {
  const classified = classifyBlocker("MOT_EXEMPT");
  assert.equal(classified.category, "INFORMATIONAL");
  assert.equal(classified.blocksReady, false);
  assert.equal(classified.blocksPickup, false);
});

test("unknown codes go to conservative admin review", () => {
  const classified = classifyBlocker("SOME_NEW_CODE");
  assert.equal(classified.category, "ADMIN_REVIEW");
  assert.equal(classified.blocksReady, true);
  assert.equal(classified.requiresAdminAction, true);
});

test("each known code exposes the required classification fields", () => {
  const classified = classifyBlocker("INSURANCE_EXPIRED");
  for (const key of [
    "category",
    "severity",
    "blocksReady",
    "blocksAcceptance",
    "blocksPickup",
    "requiresAdminAction",
    "requiresDriverAction",
    "recommendedAction",
  ]) {
    assert.equal(key in classified, true);
  }
});

test("SQL classifier stays aligned with commercial and operational codes", () => {
  const sql = readFileSync(new URL("../../supabase/migrations/20270101140000_phase6f_rc_ssot_lifecycle_rpc.sql", import.meta.url), "utf8");
  assert.match(sql, /job_eligibility_classify_reason/);
  assert.match(sql, /'BOOKING_CONFLICT'[\s\S]*'OPERATIONAL'/);
  assert.match(sql, /'VEHICLE_YEAR_POLICY'[\s\S]*'COMMERCIAL'/);
  assert.match(sql, /'MOT_EXEMPT'/);
  assert.match(sql, /job_eligibility_reason_catalog/);
  assert.doesNotMatch(sql, /LIKE '%photo%'/);
  assert.doesNotMatch(sql, /LIKE '%PHOTO%'/);
  assert.doesNotMatch(sql, /LIKE '%_missing'/);
});

test("operational engine document codes are explicitly classified", () => {
  assert.equal(classifyBlocker("insurance_certificate_expired").category, "LEGAL");
  assert.equal(classifyBlocker("phv_licence_not_approved").category, "ADMIN_REVIEW");
  assert.equal(classifyBlocker("bank_statement_missing").category, "INTERNAL");
  assert.equal(classifyBlocker("bank_statement_missing").blocksReady, false);
});
