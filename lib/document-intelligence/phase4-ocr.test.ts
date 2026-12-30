import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseDocumentText } from "./parsers";
import { canRetryOcrJob, productionOcrRecoveryBlocked } from "./ocr/ocr-job-recovery";

test("phase 4 parser guards drop false licence address and keep labelled expiry", () => {
  const tfl = parseDocumentText(
    "pco_licence",
    [
      "Transport for London",
      "Name: Mr ALEX SAMPLE",
      "Licence number: 283940",
      "Start date: 12 January 2026",
      "Expiry date: 11 January 2029",
      "Date of issue: 16 October 2025",
      "Current address of licensee: 1 TEST STREET LONDON",
      "Please note the following important information",
    ].join("\n")
  );
  assert.equal(tfl.expiry_date, "2029-01-11");
  assert.equal(tfl.issue_date, "2025-10-16");
  assert.equal(tfl.address, "1 TEST STREET LONDON");

  const castle = parseDocumentText(
    "pco_licence",
    "Castle Point Borough Council\nNAME & ADDRESS OF LICENCE HOLDER\nALEX SAMPLE\n1 TEST STREET\nCommences: 01/07/2024 Expires: 30/06/2027"
  );
  assert.equal(castle.address, null);
  assert.equal(castle.expiry_date, "2027-06-30");
});

test("phase 4 parser guards reject V5C fuel noise and MOT VIN-like test numbers", () => {
  const v5c = parseDocumentText(
    "v5c_logbook",
    "Registration number VL22 TST\nFuel type: CAR\nMake MERCEDES-BENZ"
  );
  assert.equal(v5c.fuel_type, null);

  const hybrid = parseDocumentText("v5c_logbook", "Fuel type: HYBRID\nRegistration number VL22 TST");
  assert.equal(hybrid.fuel_type, "HYBRID");

  const mot = parseDocumentText(
    "mot_certificate",
    [
      "MOT test certificate",
      "Vehicle identification number WVWZZZ1JZXW000001",
      "Registration number VL22TST",
      "Mileage",
      "14,590 miles",
      "Pass",
      "Date of the test 09.04.2026",
      "Expiry date 08.04.2027",
      "MOT test number",
      "4212 0243 2790",
    ].join("\n")
  );
  assert.equal(mot.mot_test_number, "421202432790");
  assert.equal(mot.mileage, "14590");
});

test("phase 4 OCR recovery stays blocked on production hosts", () => {
  assert.equal(productionOcrRecoveryBlocked("https://example.supabase.co"), true);
  assert.equal(productionOcrRecoveryBlocked("http://127.0.0.1:54321"), false);
  assert.equal(canRetryOcrJob(3), false);
});

test("upload OCR stays a proposal until the matrix approves the document", () => {
  const service = readFileSync(new URL("./service.ts", import.meta.url), "utf8");
  const runner = readFileSync(new URL("./auto-review-runner.ts", import.meta.url), "utf8");
  assert.doesNotMatch(service, /applyExtractedFields\(/);
  assert.match(runner, /evaluateDocumentAutoApproval/);
  assert.match(runner, /Auto-approved:/);
});
