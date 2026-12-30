import assert from "node:assert/strict";
import test from "node:test";
import {
  compactNationalInsuranceNumber,
  formatNationalInsuranceNumber,
  isValidNationalInsuranceNumber,
  maskNationalInsuranceNumber,
  nationalInsuranceStatus,
  sanitizeNationalInsuranceForLogs,
} from "./national-insurance";

test("UK National Insurance Number normalises spacing and case", () => {
  assert.equal(compactNationalInsuranceNumber("ab 12 34 56 c"), "AB123456C");
  assert.equal(formatNationalInsuranceNumber("ab123456c"), "AB 12 34 56 C");
});

test("UK National Insurance Number format validation rejects invalid prefixes", () => {
  assert.equal(isValidNationalInsuranceNumber("AB 12 34 56 C"), true);
  assert.equal(isValidNationalInsuranceNumber("BG 12 34 56 C"), false);
  assert.equal(isValidNationalInsuranceNumber("DA 12 34 56 C"), false);
  assert.equal(isValidNationalInsuranceNumber("AB 12 34 56 E"), false);
  assert.equal(isValidNationalInsuranceNumber("not-a-nino"), false);
});

test("masked National Insurance Number never returns the full value", () => {
  assert.equal(maskNationalInsuranceNumber("AB123456C"), "AB ** ** ** C");
  assert.equal(nationalInsuranceStatus({ number: null }), "missing");
  assert.equal(nationalInsuranceStatus({ number: "AB123456C" }), "declared");
  assert.equal(nationalInsuranceStatus({ reviewRequired: true }), "review_required");
  assert.equal(sanitizeNationalInsuranceForLogs("AB123456C"), "[nino:redacted]");
});
