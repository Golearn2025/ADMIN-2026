/**
 * Administrator decisions about document classification.
 *
 * A decision is bound to one file. It is stored in the admin_confirmed layer, which drivers
 * cannot write and which the database clears when the file is replaced. The original OCR
 * classification is kept beside the decision and in the audit trail.
 */
import { classificationNeedsReview, isLegalDocumentType } from "@/lib/compliance/evidence-resolution";
import type { StructuredFields } from "./types";

export type ClassificationAction = "confirm" | "correct" | "move" | "request_replacement";

export type ClassificationDecision = {
  action: ClassificationAction;
  file: string;
  slot: string;
  type: string;
  ocrClassifiedAs: string | null;
  ocrMismatch: boolean;
  ocrExtractionStatus: string | null;
  actorId: string | null;
  at: string;
  note?: string | null;
};

export type ClassificationState = "ok" | "needs_review" | "confirmed" | "corrected" | "replacement_requested" | "exempt_irrelevant";

export type ClassificationReview = {
  state: ClassificationState;
  slot: string;
  ocrClassifiedAs: string | null;
  effectiveType: string;
  wrongDocument: boolean;
  affectsEligibility: boolean;
  suggestedSlot: string | null;
  decision: ClassificationDecision | null;
  message: string | null;
};

export const CLASSIFICATION_KEY = "_classification_decision";

export const DRIVER_SLOTS = ["driving_licence", "pco_licence", "proof_of_identity", "proof_of_address", "bank_statement", "electronic_counterpart"];
export const VEHICLE_SLOTS = ["phv_licence", "insurance_certificate", "mot_certificate", "v5c_logbook", "hire_agreement"];

export const CORRECTABLE_TYPES = [...DRIVER_SLOTS, ...VEHICLE_SLOTS, "operator_licence", "driver_badge", "insurance_schedule", "hmrc_ni_letter", "other"];

const ACCEPTED_IN_SLOT: Record<string, string[]> = {
  insurance_certificate: ["insurance_schedule"],
  proof_of_identity: ["driving_licence", "passport"],
};

export function slotEntity(type: string): "driver_document" | "vehicle_document" | null {
  if (DRIVER_SLOTS.includes(type)) return "driver_document";
  if (VEHICLE_SLOTS.includes(type)) return "vehicle_document";
  return null;
}

/** Stable, non-reversible fingerprint of the stored file reference. */
export function fileFingerprint(fileUrl: string | null | undefined): string {
  const value = String(fileUrl || "").split("?")[0];
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    a = Math.imul(a ^ code, 0x01000193) >>> 0;
    b = Math.imul(b + code, 0x85ebca6b) >>> 0;
  }
  return `${a.toString(16).padStart(8, "0")}${b.toString(16).padStart(8, "0")}`;
}

export function readClassificationDecision(
  confirmed: StructuredFields | null | undefined,
  fileUrl: string | null | undefined,
  slot: string
): ClassificationDecision | null {
  const raw = confirmed?.[CLASSIFICATION_KEY];
  if (!raw || !fileUrl) return null;
  try {
    const decision = JSON.parse(raw) as ClassificationDecision;
    return decision.file === fileFingerprint(fileUrl) && decision.slot === slot ? decision : null;
  } catch {
    return null;
  }
}

function ocrFlags(slot: string, ocr: StructuredFields) {
  const classifiedAs = String(ocr._classified_as || "").trim() || null;
  const mismatch = String(ocr._classification_mismatch || "").toLowerCase() === "true";
  const extractionStatus = ocr._extraction_status || null;
  const wrong = String(extractionStatus || "").toUpperCase() === "WRONG_DOCUMENT";
  const flagged = isLegalDocumentType(slot)
    ? classificationNeedsReview({ documentType: slot, classifiedAs, classificationMismatch: mismatch, extractionStatus })
    : (wrong || mismatch) && !(classifiedAs && ACCEPTED_IN_SLOT[slot]?.includes(classifiedAs));
  return { classifiedAs, mismatch, extractionStatus, wrong, flagged };
}

export function reviewClassification(input: {
  slot: string;
  fileUrl: string | null | undefined;
  ocr: StructuredFields;
  confirmed: StructuredFields;
  motExempt?: boolean;
}): ClassificationReview {
  const decision = readClassificationDecision(input.confirmed, input.fileUrl, input.slot);
  const flags = ocrFlags(input.slot, input.ocr);
  const ocrClassifiedAs = decision?.ocrClassifiedAs ?? flags.classifiedAs;
  const suggestedSlot = ocrClassifiedAs && ocrClassifiedAs !== input.slot && slotEntity(ocrClassifiedAs) ? ocrClassifiedAs : null;
  const base: ClassificationReview = {
    state: "ok",
    slot: input.slot,
    ocrClassifiedAs,
    effectiveType: input.slot,
    wrongDocument: false,
    affectsEligibility: false,
    suggestedSlot,
    decision,
    message: null,
  };
  if (!input.fileUrl) return base;
  if (decision?.action === "confirm" || decision?.action === "move") {
    return { ...base, state: "confirmed", suggestedSlot: null, message: "Document type confirmed by an administrator." };
  }
  if (decision?.action === "correct") {
    return {
      ...base,
      state: "corrected",
      effectiveType: decision.type,
      suggestedSlot: slotEntity(decision.type) ? decision.type : null,
      message: "An administrator recorded a different document type for this file.",
    };
  }
  if (decision?.action === "request_replacement") {
    return { ...base, state: "replacement_requested", message: "A replacement has been requested." };
  }
  if (!flags.flagged) return base;
  if (input.slot === "mot_certificate" && input.motExempt) {
    return {
      ...base,
      state: "exempt_irrelevant",
      message: "This file may not be an MOT certificate. It stays in the history and does not block jobs while the MOT exemption applies.",
    };
  }
  return {
    ...base,
    state: "needs_review",
    wrongDocument: flags.wrong,
    affectsEligibility: isLegalDocumentType(input.slot) && input.slot !== "bank_statement",
    message:
      ocrClassifiedAs && ocrClassifiedAs !== "unknown" && ocrClassifiedAs !== input.slot
        ? "OCR read this file as a different document type."
        : "OCR could not recognise this document type.",
  };
}

export function buildClassificationDecision(input: {
  action: ClassificationAction;
  fileUrl: string;
  slot: string;
  type?: string | null;
  ocr: StructuredFields;
  previous?: ClassificationDecision | null;
  actorId: string | null;
  at: string;
  note?: string | null;
}): ClassificationDecision {
  const flags = ocrFlags(input.slot, input.ocr);
  const type = input.action === "confirm" || input.action === "request_replacement" ? input.slot : String(input.type || "");
  if (!CORRECTABLE_TYPES.includes(type)) throw new Error("Choose a valid document type");
  if (input.action === "correct" && type === input.slot) throw new Error("Choose a different type, or confirm the current one");
  return {
    action: input.action,
    file: fileFingerprint(input.fileUrl),
    slot: input.slot,
    type,
    ocrClassifiedAs: input.previous?.ocrClassifiedAs ?? input.ocr._ocr_classified_as ?? flags.classifiedAs,
    ocrMismatch: input.previous?.ocrMismatch ?? flags.mismatch,
    ocrExtractionStatus: input.previous?.ocrExtractionStatus ?? flags.extractionStatus,
    actorId: input.actorId,
    at: input.at,
    note: input.note || null,
  };
}

/**
 * Project a decision onto the OCR metadata that the live SQL engine reads.
 * The raw OCR classification is preserved in `_ocr_*` keys.
 */
export function applyClassificationDecision(ocr: StructuredFields, decision: ClassificationDecision | null): StructuredFields {
  if (!decision) return ocr;
  const raw = {
    _ocr_classified_as: ocr._ocr_classified_as ?? ocr._classified_as ?? null,
    _ocr_classification_mismatch: ocr._ocr_classification_mismatch ?? ocr._classification_mismatch ?? null,
    _ocr_extraction_status: ocr._ocr_extraction_status ?? ocr._extraction_status ?? null,
  };
  if (decision.action === "request_replacement") return ocr;
  if (decision.action === "correct") {
    return { ...ocr, ...raw, _classified_as: decision.type, _classification_mismatch: "true" };
  }
  const status = String(raw._ocr_extraction_status || "").toUpperCase();
  return {
    ...ocr,
    ...raw,
    _classified_as: decision.slot,
    _classification_mismatch: "false",
    _extraction_status: status === "WRONG_DOCUMENT" ? "ADMIN_CLASSIFIED" : raw._ocr_extraction_status,
  };
}

export function canMoveToSlot(input: {
  from: string;
  to: string;
  target: { file_url?: string | null; status?: string | null } | null | undefined;
}): { ok: true } | { ok: false; error: string } {
  if (input.from === input.to) return { ok: false, error: "The document is already in this slot" };
  if (!slotEntity(input.to)) return { ok: false, error: "Choose a valid slot" };
  if (input.target?.file_url) {
    return {
      ok: false,
      error:
        input.target.status === "approved"
          ? "That slot already holds an approved document. It will not be overwritten."
          : "That slot already holds a file. It will not be overwritten.",
    };
  }
  return { ok: true };
}
