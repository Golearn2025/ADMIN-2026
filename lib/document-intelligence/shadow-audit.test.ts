import assert from "node:assert/strict";
import test from "node:test";
import { documentTypeMismatch } from "./classify";
import { extractDocument } from "./extraction";
import { parseDocumentText } from "./parsers";
import { compareShadowFields } from "./shadow/compare";
import { extraDocumentLooksWrong } from "./shadow/extras";
import { buildShadowExceptions, extractionStatusFor } from "./shadow/exceptions";
import { dataCheckStatus, primaryQueue } from "./shadow/queues";
import { buildShadowSummary } from "./shadow/summary";
import type { ShadowDocumentResult } from "./shadow/types";

test("formatting-only OCR differences are not treated as genuine mismatches", () => {
  const diffs = compareShadowFields({
    documentType: "mot_certificate",
    previous: { vehicle_registration: "AB12 CDE" },
    next: { vehicle_registration: "AB12CDE" },
    confirmed: {},
    declared: { vehicle_registration: "AB12CDE" },
  });
  const plate = diffs.find((item) => item.key === "vehicle_registration");
  assert.equal(plate?.kind, "formatting_only");
});

test("confirmed values that contradict new OCR create a targeted exception", () => {
  const extraction = extractDocument({
    slotType: "mot_certificate",
    text: "MOT Test Certificate\nVT20\nRegistration AB12CDE\nMOT test number 123456789012\nPass\nExpiry date 12/10/2026",
  });
  const diffs = compareShadowFields({
    documentType: "mot_certificate",
    previous: { vehicle_registration: "AB12CDE" },
    next: extraction.fields,
    confirmed: { vehicle_registration: "ZZ99ZZZ" },
    declared: { vehicle_registration: "ZZ99ZZZ" },
  });
  const exceptions = buildShadowExceptions({
    slotType: "mot_certificate",
    ocr: {
      providerId: "rapidocr-ppocrv6",
      text: "MOT Test Certificate VT20",
      confidence: 0.9,
      skipped: false,
      reason: null,
      pageCount: 1,
      pages: [],
    },
    extraction,
    diffs,
    adminConfirmed: true,
  });
  assert.equal(
    exceptions.some((item) => item.category === "contradiction_with_confirmed_value"),
    true
  );
});

test("PDF page-limit leftovers become an explicit missing-page exception", () => {
  const exceptions = buildShadowExceptions({
    slotType: "phv_licence",
    ocr: {
      providerId: "rapidocr-ppocrv6",
      text: "Private Hire Vehicle Licence",
      confidence: 0.8,
      skipped: false,
      reason: null,
      pageCount: 24,
      pages: [
        {
          page: 21,
          status: "PROCESSING_ERROR",
          textLength: 0,
          confidence: null,
          blank: false,
          flags: ["page_limit"],
          error: "PDF has 24 pages; OCR processed the first 20",
        },
      ],
    },
    extraction: extractDocument({
      slotType: "phv_licence",
      text: "Transport for London\nPrivate Hire Vehicle Licence\nLicence number 12345",
      pageCount: 24,
    }),
    diffs: [],
    adminConfirmed: false,
  });
  assert.equal(exceptions.some((item) => item.category === "processing_failure"), true);
});

test("shadow summary counts exception documents and fields separately", () => {
  const row = {
    documentId: "doc-1",
    expectedDocumentType: "v5c_logbook",
    extractionStatus: "NEEDS_REVIEW",
    pagesProcessed: 2,
    processingDurationMs: 10,
    adminConfirmed: false,
    error: null,
    template: "v5c-keeper",
    exceptions: [
      {
        category: "missing_page",
        severity: "high",
        fieldKey: "keeper_name",
        reason: "missing keeper",
        recommendedAction: "request page",
      },
    ],
    fieldDiffs: [],
  } as unknown as ShadowDocumentResult;
  const summary = buildShadowSummary([row]);
  assert.equal(summary.exceptionsByCategory.missing_page.documents, 1);
  assert.equal(summary.exceptionsByCategory.missing_page.fields, 1);
});

test("unknown OCR text is classification uncertainty, not a confirmed wrong document", () => {
  assert.equal(documentTypeMismatch("mot_certificate", "blurry photo with no document labels").mismatch, false);
  assert.equal(documentTypeMismatch("pco_licence", "VANTAGE LANE\nPremium Chauffeur Service\nConfirm Ride").mismatch, true);
});

test("a PHV and V5C bundle is not rejected when the PHV slot evidence is present", () => {
  const text = `
UNITED KINGDOM REGISTRATION CERTIFICATE V5C
Registered keeper SAMPLE CARS LTD
Transport for London
This licence is granted to act as a private hire vehicle
`;
  assert.equal(documentTypeMismatch("phv_licence", text).mismatch, false);
});

test("a photocard in the optional counterpart slot is a valid alternative, not a rejection", () => {
  assert.equal(
    extraDocumentLooksWrong(
      "electronic_counterpart",
      "DRIVING LICENCE\n1. SAMPLE\n2. ALEX\n4a. 01.01.2020\n4b. 01.01.2030\n5. SAMPLE123456AB9CD"
    ),
    null
  );
});

test("TfL authority aliases do not contradict a confirmed TfL value", () => {
  const diffs = compareShadowFields({
    documentType: "pco_licence",
    previous: {},
    next: { issuing_authority: "TfL" },
    confirmed: { issuing_authority: "Transport for London" },
    declared: { issuing_authority: "TfL" },
  });
  assert.equal(diffs.find((item) => item.key === "issuing_authority")?.confirmedContradiction, false);
});

test("a correctly extracted driving licence awaiting DVLA is not an OCR failure", () => {
  const extraction = extractDocument({
    slotType: "driving_licence",
    text: "DRIVING LICENCE\n1. SAMPLE\n2. ALEX\n3. 01.01.1990\n4a. 01.01.2020\n4b. 01.01.2030\n5. SAMPLE123456AB9CD\nDVLA",
  });
  const ocr = {
    providerId: "rapidocr-ppocrv6",
    text: "DRIVING LICENCE SAMPLE",
    confidence: 0.9,
    skipped: false,
    reason: null,
    pageCount: 1,
    pages: [],
  };
  const exceptions = buildShadowExceptions({
    slotType: "driving_licence",
    ocr,
    extraction,
    diffs: [],
    adminConfirmed: true,
  });
  assert.equal(extractionStatusFor(exceptions, ocr), "EXTRACTED");
  assert.equal(primaryQueue(exceptions), "OFFICIAL_VERIFICATION_REQUIRED");
  assert.equal(
    dataCheckStatus({ extractionStatus: "EXTRACTED", exceptions, adminConfirmed: true }),
    "OCR extracted · DVLA pending"
  );
});

test("MOT OCR Pass7 is read as PASS and a badge without expiry is not given an invented date", () => {
  assert.equal(parseDocumentText("mot_certificate", "MOT test certificate\nPass7\nRegistration AB12CDE").test_result, "PASS");
  const badge = extractDocument({
    slotType: "pco_licence",
    text: "Licensed London\nPrivate Hire Driver\n330112\nALEX SAMPLE",
  });
  assert.equal(badge.fields.expiry_date, null);
  assert.equal(badge.evidence.expiry_date?.status, "NOT_PRESENT");
});

test("a photocard in the counterpart slot stays supporting evidence, not DVLA verification", () => {
  const text = "DRIVING LICENCE\n1. SAMPLE\n2. ALEX\n4a. 01.01.2020\n4b. 01.01.2030\n5. SAMPLE123456AB9CD";
  const extraction = extractDocument({ slotType: "electronic_counterpart", text });
  const ocr = { providerId: "rapidocr-ppocrv6", text, confidence: 0.9, skipped: false, reason: null, pageCount: 1, pages: [] };
  const exceptions = buildShadowExceptions({ slotType: "electronic_counterpart", ocr, extraction, diffs: [], adminConfirmed: false });
  assert.equal(
    exceptions.some((item) => /does not satisfy official DVLA entitlement verification/.test(item.reason)),
    true
  );
  assert.equal(
    exceptions.some((item) => item.category === "optional_supporting_document"),
    true
  );
  assert.equal(
    exceptions.some((item) => item.category === "missing_required_information" && item.fieldKey === "check_code"),
    false
  );
  assert.equal(
    exceptions.some((item) => item.category === "external_verification_required"),
    true
  );
});

test("a V5C in the hire agreement slot stays supporting evidence, not a rental agreement", () => {
  const text = "UNITED KINGDOM REGISTRATION CERTIFICATE V5C\nRegistration number AB12CDE\nRegistered keeper A SAMPLE";
  const extraction = extractDocument({ slotType: "hire_agreement", text });
  const ocr = { providerId: "rapidocr-ppocrv6", text, confidence: 0.9, skipped: false, reason: null, pageCount: 1, pages: [] };
  const exceptions = buildShadowExceptions({ slotType: "hire_agreement", ocr, extraction, diffs: [], adminConfirmed: false });
  assert.equal(
    exceptions.some((item) => /does not establish a rental agreement/.test(item.reason)),
    true
  );
  assert.equal(
    exceptions.some((item) => item.category === "optional_supporting_document"),
    true
  );
  assert.equal(
    exceptions.some((item) => item.category === "missing_required_information"),
    false
  );
});
