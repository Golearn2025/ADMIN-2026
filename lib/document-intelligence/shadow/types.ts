import type { FieldEvidence } from "../extraction";
import type { OcrPageEvidence } from "../ocr/provider";
import type { StructuredFields } from "../types";

export const SHADOW_STRUCTURED_TYPES = [
  "driving_licence",
  "pco_licence",
  "phv_licence",
  "insurance_certificate",
  "mot_certificate",
  "v5c_logbook",
] as const;

export const SHADOW_EXTRA_TYPES = ["electronic_counterpart", "hire_agreement"] as const;

export const EXCEPTION_CATEGORIES = [
  "wrong_document",
  "missing_page",
  "unreadable_document",
  "unknown_template",
  "critical_field_mismatch",
  "missing_required_information",
  "contradiction_with_confirmed_value",
  "insurance_coverage_unclear",
  "external_verification_required",
  "optional_supporting_document",
  "processing_failure",
] as const;

export type ExceptionCategory = (typeof EXCEPTION_CATEGORIES)[number];
export type ExceptionSeverity = "critical" | "high" | "medium" | "low";

export type ShadowException = {
  category: ExceptionCategory;
  severity: ExceptionSeverity;
  fieldKey: string | null;
  reason: string;
  recommendedAction: string;
};

export type FieldDiffKind = "same" | "formatting_only" | "genuine" | "previous_missing" | "new_missing";

export type ShadowFieldDiff = {
  key: string;
  previous: string | null;
  next: string | null;
  confirmed: string | null;
  declared: string | null;
  kind: FieldDiffKind;
  confirmedContradiction: boolean;
};

export type ShadowInventoryRow = {
  documentId: string;
  driverId: string | null;
  vehicleId: string | null;
  entityType: string;
  documentType: string;
  status: string | null;
  fileUrl: string;
  mimeType: string | null;
  adminConfirmed: boolean;
  declaredFields: StructuredFields;
  previousOcrFields: StructuredFields;
  confirmedFields: StructuredFields;
};

export type ShadowDocumentResult = {
  documentId: string;
  driverId: string | null;
  vehicleId: string | null;
  entityType: string;
  expectedDocumentType: string;
  actualDocumentType: string | null;
  issuingAuthority: string | null;
  insuranceProvider: string | null;
  template: string | null;
  templateVersion: string | null;
  ocrEngineVersion: string | null;
  fileFingerprint: string | null;
  mimeType: string | null;
  pageCount: number | null;
  pagesProcessed: number;
  pages: OcrPageEvidence[];
  extractedFields: StructuredFields;
  fieldEvidence: Record<string, FieldEvidence>;
  extractionStatus: string;
  ocrText: string | null;
  processingDurationMs: number;
  previousOcrFields: StructuredFields;
  declaredFields: StructuredFields;
  confirmedFields: StructuredFields;
  adminConfirmed: boolean;
  fieldDiffs: ShadowFieldDiff[];
  exceptions: ShadowException[];
  error: string | null;
  processedAt: string;
};

export type ShadowReviewAction =
  | "confirm_value"
  | "correct_value"
  | "confirm_legitimate_difference"
  | "request_replacement"
  | "request_missing_page"
  | "request_supporting_document"
  | "mark_official_verification"
  | "rescan"
  | "save_and_next"
  | "undo_last";

export const CORRECTION_REASONS = [
  "OCR_CHARACTER_ERROR",
  "WRONG_FIELD_MAPPING",
  "WRONG_PAGE_SELECTION",
  "INCORRECT_DECLARED_VALUE",
  "INCORRECT_PREVIOUS_CONFIRMATION",
  "NORMALIZATION_ERROR",
  "TEMPLATE_ERROR",
  "CLASSIFICATION_ERROR",
  "LEGITIMATE_DIFFERENCE",
  "DOCUMENT_REPLACED",
  "POOR_IMAGE_QUALITY",
  "MISSING_INFORMATION",
  "OTHER",
] as const;

export type CorrectionReason = (typeof CORRECTION_REASONS)[number];

export type ShadowReviewDecision = {
  documentId: string;
  fieldKey: string | null;
  action: ShadowReviewAction;
  value: string | null;
  note: string | null;
  decidedAt: string;
  correctionReason?: CorrectionReason | null;
};

export type CorrectionRecord = {
  documentId: string;
  documentType: string;
  template: string | null;
  templateVersion: string | null;
  authorityOrProvider: string | null;
  fieldName: string | null;
  originalExtractedValue: string | null;
  correctedValue: string | null;
  correctionReason: CorrectionReason | null;
  sourcePage: number | null;
  fieldEvidence: string | null;
  ocrEngineVersion: string | null;
  fileFingerprint: string | null;
  reviewedAt: string;
  administratorDecision: ShadowReviewAction;
};

export const CRITICAL_FIELDS: Record<string, string[]> = {
  driving_licence: ["licence_number", "surname", "forenames", "date_of_birth", "expiry_date"],
  pco_licence: ["licence_number", "issuing_authority", "expiry_date", "full_name"],
  phv_licence: ["licence_number", "issuing_authority", "vehicle_registration", "expiry_date"],
  insurance_certificate: ["policy_number", "expiry_date", "hire_and_reward", "covered_vehicle_registrations"],
  mot_certificate: ["vehicle_registration", "mot_test_number", "expiry_date", "test_result"],
  v5c_logbook: ["vehicle_registration", "keeper_name", "vehicle_make", "first_registration_date"],
  electronic_counterpart: ["licence_number", "check_code"],
  hire_agreement: ["vehicle_registration", "hirer_name", "rental_company"],
};
