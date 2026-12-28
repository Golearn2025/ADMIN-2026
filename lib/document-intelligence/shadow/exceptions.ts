import { fieldsForDocumentType } from "../field-catalog";
import { normaliseComparable } from "../normalize";
import type { DocumentExtraction } from "../extraction";
import type { OcrResult } from "../ocr/provider";
import { CRITICAL_FIELDS, type ShadowException, type ShadowFieldDiff } from "./types";

const REQUIRED_FIELDS: Record<string, string[]> = {
  driving_licence: ["licence_number", "surname", "expiry_date"],
  pco_licence: ["licence_number", "expiry_date"],
  phv_licence: ["licence_number", "vehicle_registration", "expiry_date"],
  insurance_certificate: ["policy_number", "expiry_date"],
  mot_certificate: ["vehicle_registration", "expiry_date", "test_result"],
  v5c_logbook: ["vehicle_registration"],
};

function qualityUnreadable(ocr: OcrResult) {
  const flags = [...(ocr.qualityFlags || []), ...(ocr.pages || []).flatMap((page) => page.flags)];
  return flags.some((flag) => /blur|unreadable|low_contrast|too_small|extreme_crop/i.test(flag));
}

export function buildShadowExceptions(input: {
  slotType: string;
  ocr: OcrResult;
  extraction: DocumentExtraction | null;
  diffs: ShadowFieldDiff[];
  adminConfirmed: boolean;
}): ShadowException[] {
  const exceptions: ShadowException[] = [];
  const { ocr, extraction, slotType } = input;

  if (ocr.skipped || !ocr.text.trim()) {
    exceptions.push({
      category: ocr.reason?.toLowerCase().includes("type") ? "processing_failure" : "unreadable_document",
      severity: "critical",
      fieldKey: null,
      reason: ocr.reason || "OCR could not read this document",
      recommendedAction: "Request a clearer replacement document",
    });
  }

  if ((ocr.pages || []).some((page) => page.flags.includes("page_limit"))) {
    exceptions.push({
      category: "processing_failure",
      severity: "critical",
      fieldKey: null,
      reason: "PDF exceeds the OCR safety page limit; remaining pages were not processed",
      recommendedAction: "Inspect the remaining pages in shadow mode with the safety limit",
    });
  }

  if ((ocr.pages || []).some((page) => (page.blank || page.status === "PROCESSING_ERROR") && !page.flags.includes("page_limit"))) {
    exceptions.push({
      category: "missing_page",
      severity: "high",
      fieldKey: null,
      reason: "One or more PDF pages were blank or failed to render",
      recommendedAction: "Request the missing page or rescan",
    });
  }

  if (qualityUnreadable(ocr) && ocr.text.trim()) {
    exceptions.push({
      category: "unreadable_document",
      severity: "high",
      fieldKey: null,
      reason: "Image quality flags indicate a blurry, cropped or low-contrast document",
      recommendedAction: "Request a clearer replacement if critical fields are missing",
    });
  }

  if (!extraction) return exceptions;

  if (extraction.mismatch) {
    exceptions.push({
      category: "wrong_document",
      severity: "critical",
      fieldKey: null,
      reason: extraction.mismatchMessage || "Uploaded file does not match the document slot",
      recommendedAction: "Request the correct document",
    });
  }

  if (
    extraction.classification.documentType === "unknown" ||
    extraction.template?.includes("generic") ||
    extraction.classification.exception
  ) {
    if (!extraction.mismatch) {
      exceptions.push({
        category: "unknown_template",
        severity: "high",
        fieldKey: null,
        reason: "Document layout is not a validated template",
        recommendedAction: "Review manually; do not auto-approve",
      });
    }
  }

  if (extraction.classification.documentType === "grant_letter") {
    exceptions.push({
      category: "wrong_document",
      severity: "critical",
      fieldKey: null,
      reason: "Grant letter is supporting evidence and is not the vehicle licence itself",
      recommendedAction: "Request the PHV licence certificate",
    });
  }

  const evidence = extraction.evidence;
  for (const key of REQUIRED_FIELDS[slotType] || []) {
    const status = evidence[key]?.status;
    if (!ocr.text.trim() || extraction.mismatch) continue;
    if (!extraction.fields[key] && status !== "NOT_APPLICABLE") {
      exceptions.push({
        category: status === "MISSING_PAGE" ? "missing_page" : "missing_required_information",
        severity: "high",
        fieldKey: key,
        reason: `${key} could not be extracted`,
        recommendedAction: status === "MISSING_PAGE" ? "Request the missing page" : "Review the original document",
      });
    }
  }

  if (slotType === "v5c_logbook") {
    const keeperMissing = evidence.keeper_name?.status === "MISSING_PAGE";
    const vehicleMissing = evidence.vehicle_make?.status === "MISSING_PAGE";
    if (keeperMissing || vehicleMissing) {
      exceptions.push({
        category: "missing_page",
        severity: "high",
        fieldKey: keeperMissing ? "keeper_name" : "vehicle_make",
        reason: keeperMissing
          ? "V5C registered keeper section is missing"
          : "V5C vehicle details section is missing",
        recommendedAction: "Request the missing V5C page",
      });
    }
  }

  if (slotType === "insurance_certificate") {
    const cover = extraction.fields.hire_and_reward;
    if (cover !== "yes" && cover !== "true") {
      exceptions.push({
        category: "insurance_coverage_unclear",
        severity: "critical",
        fieldKey: "hire_and_reward",
        reason: "Hire and Reward cover cannot be confirmed from the certificate alone",
        recommendedAction: "Review the permitted-use clause or request the schedule",
      });
    }
  }

  const critical = new Set(CRITICAL_FIELDS[slotType] || []);
  for (const diff of input.diffs) {
    if (diff.confirmedContradiction) {
      exceptions.push({
        category: "contradiction_with_confirmed_value",
        severity: "critical",
        fieldKey: diff.key,
        reason: `New OCR contradicts the administrator-confirmed ${diff.key}`,
        recommendedAction: "Review the original evidence; do not overwrite the confirmed value",
      });
    } else if (diff.kind === "genuine" && critical.has(diff.key) && !input.adminConfirmed) {
      exceptions.push({
        category: "critical_field_mismatch",
        severity: "critical",
        fieldKey: diff.key,
        reason: `Declared and new OCR values differ for ${diff.key}`,
        recommendedAction: "Confirm the value from the original document",
      });
    }
  }

  if (slotType === "driving_licence" || slotType === "electronic_counterpart") {
    exceptions.push({
      category: "external_verification_required",
      severity: "medium",
      fieldKey: null,
      reason: "Official DVLA verification is still outstanding",
      recommendedAction: "Keep extraction separate from official verification",
    });
  }

  if (slotType === "electronic_counterpart") {
    const photocardAlternative =
      extraction.classification.documentType === "driving_licence" ||
      (/\b4a\b|\b4b\b/i.test(ocr.text) && !/check code|licence summary/i.test(ocr.text));
    if (photocardAlternative) {
      exceptions.push({
        category: "optional_supporting_document",
        severity: "medium",
        fieldKey: "check_code",
        reason:
          "A photocard in the optional counterpart slot is an alternative or duplicate document and does not satisfy official DVLA entitlement verification",
        recommendedAction: "Keep the photocard as supporting evidence and complete official DVLA verification",
      });
    } else if (ocr.text.trim() && !extraction.fields.check_code) {
      exceptions.push({
        category: "missing_required_information",
        severity: "medium",
        fieldKey: "check_code",
        reason: "Electronic counterpart check code could not be extracted",
        recommendedAction: "Review the counterpart or request a current DVLA check code",
      });
    }
  }

  if (slotType === "hire_agreement") {
    const looksLikeV5c =
      extraction.classification.documentType === "v5c_logbook" ||
      /registration certificate|registered keeper|\bv5c\b/i.test(ocr.text);
    const looksLikeHire = /permission letter|hire agreement|rental agreement|rent-to-buy|rent to buy/i.test(ocr.text);
    if (looksLikeV5c && !looksLikeHire) {
      exceptions.push({
        category: "optional_supporting_document",
        severity: "medium",
        fieldKey: "agreement_reference",
        reason: "A V5C is supporting vehicle evidence and does not establish a rental agreement or authorization to use the vehicle",
        recommendedAction: "Keep the V5C as supporting evidence and request a hire agreement if the driver is not the registered keeper",
      });
    }
  }

  if (slotType === "pco_licence" && extraction.template === "tfl-driver-badge" && !extraction.fields.expiry_date) {
    exceptions.push({
      category: "missing_required_information",
      severity: "medium",
      fieldKey: "expiry_date",
      reason: "A TfL badge without a printed expiry date does not prove that the underlying driver licence has no expiry requirement",
      recommendedAction: "Request the supporting TfL driver licence certificate",
    });
  }

  if (
    slotType === "pco_licence" &&
    extraction.template === "hertsmere-badge" &&
    (!extraction.fields.licence_number || !extraction.fields.expiry_date)
  ) {
    exceptions.push({
      category: "missing_required_information",
      severity: "medium",
      fieldKey: extraction.fields.licence_number ? "expiry_date" : "licence_number",
      reason: "A Hertsmere badge is missing a compliance field that the supporting certificate normally carries",
      recommendedAction: "Request the supporting Hertsmere driver certificate",
    });
  }

  const seen = new Set<string>();
  return exceptions.filter((item) => {
    const key = `${item.category}:${item.fieldKey || ""}:${item.reason}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function extractionStatusFor(exceptions: ShadowException[], ocr: OcrResult): string {
  if (exceptions.some((item) => item.category === "processing_failure")) return "PROCESSING_ERROR";
  if (!ocr.text.trim()) return "UNREADABLE";
  if (exceptions.some((item) => item.category === "wrong_document")) return "WRONG_DOCUMENT";
  if (exceptions.some((item) => item.category === "unreadable_document") && !ocr.text.trim()) return "UNREADABLE";
  if (exceptions.some((item) => item.category === "unknown_template")) return "UNKNOWN_TEMPLATE";
  if (exceptions.some((item) => item.category === "missing_page")) return "MISSING_PAGE";
  const remaining = exceptions.filter(
    (item) => item.category !== "external_verification_required" && item.category !== "optional_supporting_document"
  );
  if (remaining.length) return "NEEDS_REVIEW";
  return "EXTRACTED";
}

export function comparableFieldValue(value: string | null | undefined, key: string) {
  return normaliseComparable(value ?? null, key);
}

export function catalogKeys(documentType: string) {
  try {
    return fieldsForDocumentType(documentType).map((field) => field.key);
  } catch {
    return [];
  }
}
