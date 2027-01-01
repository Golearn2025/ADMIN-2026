import assert from "node:assert/strict";
import test from "node:test";
import {
  classificationContradictsDocument,
  classificationNeedsReview,
  resolveDocumentAuthority,
  resolveOperationalDate,
} from "./evidence-resolution";

test("OCR named authority wins over unreadable table and historical confirmation text", () => {
  const resolved = resolveDocumentAuthority({
    table: "Please note the following important",
    confirmed: "Please note the following important",
    declared: "Please note the following important",
    ocr: "TfL",
  });
  assert.equal(resolved.value, "TfL");
  assert.equal(resolved.conflict, false);
});

test("named OCR and named table that disagree require review", () => {
  const resolved = resolveDocumentAuthority({
    table: "Hertsmere",
    ocr: "TfL",
  });
  assert.equal(resolved.conflict, true);
  assert.equal(resolved.value, "Hertsmere");
});

test("administrator confirmed authority wins over OCR proposal", () => {
  const resolved = resolveDocumentAuthority({
    confirmed: "Hertsmere",
    ocr: "TfL",
  });
  assert.equal(resolved.conflict, true);
  assert.equal(resolved.value, "Hertsmere");
});

test("OCR first registration does not beat an administrator confirmed date", () => {
  assert.equal(
    resolveOperationalDate({
      confirmed: "2026-11-18",
      ocr: "2019-04-01",
    }),
    "2026-11-18"
  );
});

test("unconfirmed OCR dates are not operational values", () => {
  assert.equal(
    resolveOperationalDate({
      ocr: "2019-04-01",
    }),
    null
  );
});

test("wrong MOT classification is a legal evidence contradiction", () => {
  assert.equal(
    classificationContradictsDocument({
      documentType: "mot_certificate",
      classifiedAs: "phv_licence",
      classificationMismatch: true,
      extractionStatus: "WRONG_DOCUMENT",
    }),
    true
  );
  assert.equal(
    classificationContradictsDocument({
      documentType: "phv_licence",
      classifiedAs: "v5c_logbook",
      classificationMismatch: true,
      extractionStatus: "EXTRACTED",
    }),
    false
  );
  assert.equal(
    classificationNeedsReview({
      documentType: "phv_licence",
      classifiedAs: "v5c_logbook",
      classificationMismatch: true,
      extractionStatus: "EXTRACTED",
    }),
    true
  );
  assert.equal(
    classificationContradictsDocument({
      documentType: "mot_certificate",
      classifiedAs: "unknown",
      extractionStatus: "NEEDS_REVIEW",
    }),
    false
  );
});
