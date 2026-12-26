import assert from "node:assert/strict";
import test from "node:test";
import { classifyDocumentText, documentTypeMismatch } from "./classify";
import { matchStatus } from "./comparison";
import { looksUnreadable, normalizeRegistration } from "./normalize";
import { readableLicenceAuthority } from "./authority";

test("registration plates match with or without spaces", () => {
  assert.equal(normalizeRegistration("LR26 MWJ"), "LR26MWJ");
  assert.equal(matchStatus("LR26MWJ", "LR26 MWJ", "vehicle_registration"), "match");
  assert.equal(matchStatus("AB12CDE", "XY99ZZZ", "vehicle_registration"), "mismatch");
});

test("missing driver-entered value is not a mismatch", () => {
  assert.equal(matchStatus(null, "TfL", "issuing_authority"), "missing");
  assert.equal(matchStatus("", "2027-06-09", "expiry_date"), "missing");
});

test("UK and ISO dates compare as the same day", () => {
  assert.equal(matchStatus("09/06/2027", "2027-06-09", "expiry_date"), "match");
});

test("Mercedes-Benz and MERCEDES BENZ match", () => {
  assert.equal(matchStatus("Mercedes-Benz", "MERCEDES BENZ", "vehicle_make"), "match");
});

test("V5C text in an MOT slot is a classification mismatch", () => {
  const text = "Registration Certificate V5C Registered keeper Document reference number";
  assert.equal(classifyDocumentText(text).likelyType, "v5c_logbook");
  assert.equal(documentTypeMismatch("mot_certificate", text).mismatch, true);
  assert.equal(documentTypeMismatch("v5c_logbook", text).mismatch, false);
});

test("OCR prose never becomes a verified licensing authority", () => {
  assert.equal(readableLicenceAuthority("Please note the following important"), null);
  assert.equal(readableLicenceAuthority("The holder is entitled to carry out"), null);
  assert.equal(readableLicenceAuthority("Further"), null);
  assert.equal(looksUnreadable("to"), true);
});
