import assert from "node:assert/strict";
import test from "node:test";
import { classifyDocumentText, documentTypeMismatch } from "./classify";

test("VL-00065 HMRC National Insurance letter is not a driving licence or bank statement", () => {
  const text = "HM Revenue & Customs National Insurance Number Your National Insurance number is shown below";
  const classified = classifyDocumentText(text);
  assert.equal(classified.documentType, "hmrc_ni_letter");
  const mismatch = documentTypeMismatch("bank_statement", text);
  assert.equal(mismatch.mismatch, true);
  assert.match(String(mismatch.message || ""), /HMRC National Insurance letter/);
});

test("VL-00024 insurance slot containing a TfL driver badge is a wrong document", () => {
  const text = "Licensed London Private Hire Driver Badge to be worn when working Transport for London";
  const classified = classifyDocumentText(text);
  assert.equal(classified.documentType, "driver_badge");
  assert.equal(documentTypeMismatch("insurance_certificate", text).mismatch, true);
});

test("VL-00004 MOT slot containing a PHV licence is a wrong document", () => {
  const text = "Private Hire Vehicle Licence This licence authorises the vehicle specified below to be used as a private hire vehicle";
  const classified = classifyDocumentText(text);
  assert.equal(classified.documentType, "phv_licence");
  assert.equal(documentTypeMismatch("mot_certificate", text).mismatch, true);
});

test("a genuine bank statement remains compatible with the bank statement slot", () => {
  const text = "Bank statement Statement of account Sort code Account number";
  assert.equal(classifyDocumentText(text).documentType, "bank_statement");
  assert.equal(documentTypeMismatch("bank_statement", text).mismatch, false);
});

test("a UK driving licence can satisfy the proof of identity slot", () => {
  const text = "DRIVING LICENCE DVLA 4a. 01.01.2020 4b. 01.01.2030";
  assert.equal(documentTypeMismatch("proof_of_identity", text).mismatch, false);
});

test("a social media screenshot is not classified as a V5C", () => {
  const text = "facebook Sponsored · Mercedes-Benz Romania STUDIO BUCHAREST";
  assert.equal(classifyDocumentText(text).documentType, "unknown");
  assert.equal(documentTypeMismatch("v5c_logbook", text).mismatch, true);
});

test("empty OCR text is unknown and is not classified as a driving licence", () => {
  assert.equal(classifyDocumentText("").documentType, "unknown");
  assert.equal(classifyDocumentText("   ").documentType, "unknown");
});

test("a bank statement slot containing a driving licence remains a wrong document", () => {
  const text = "DRIVING LICENCE DVLA 4a. 01.01.2020 4b. 01.01.2030";
  assert.equal(classifyDocumentText(text).documentType, "driving_licence");
  assert.equal(documentTypeMismatch("bank_statement", text).mismatch, true);
});
