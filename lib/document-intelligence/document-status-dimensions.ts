import { londonTodayIso } from "@/lib/utils/uk-date";
import { isRequiredPhotographType, standardForDocumentType } from "./document-standards";
import { isStructuredDocumentType } from "./field-catalog";
import type { FieldComparison, MotOperatorDue } from "./types";

export const DOCUMENT_APPROVAL_STATES = [
  "not_provided",
  "pending_review",
  "approved",
  "rejected",
  "replacement_requested",
] as const;

export const EXTRACTION_STATUSES = [
  "not_extracted",
  "extracted",
  "partially_extracted",
  "extraction_failed",
  "unsupported_structure",
  "document_type_mismatch",
  "not_applicable",
] as const;

export const EVIDENCE_VERIFICATION_STATES = [
  "unconfirmed",
  "administrator_confirmed",
  "partially_confirmed",
  "officially_verified",
  "official_verification_required",
  "conflicting_evidence",
] as const;

export type DocumentApprovalState = (typeof DOCUMENT_APPROVAL_STATES)[number];
export type ExtractionStatus = (typeof EXTRACTION_STATUSES)[number];
export type EvidenceVerificationState = (typeof EVIDENCE_VERIFICATION_STATES)[number];

export type DocumentApprovalLabel =
  | "Not provided"
  | "Pending review"
  | "Approved"
  | "Rejected"
  | "Replacement requested"
  | "Expired";

export type ExtractionStatusLabel =
  | "Not extracted"
  | "Extracted"
  | "Partially extracted"
  | "Extraction failed"
  | "Unsupported structure"
  | "Document type mismatch"
  | "Not applicable";

export type EvidenceVerificationLabel =
  | "Unconfirmed"
  | "Administrator confirmed"
  | "Partially confirmed"
  | "Officially verified"
  | "Official verification required"
  | "Conflicting evidence";

export type FieldRequirement = "critical" | "required" | "optional" | "authority_conditional";

export type OperationalComplianceDisplay = {
  source: "existing_document_assessment";
  infersFromOcrCompleteness: false;
  infersFromAdministratorApproval: false;
  label: string;
};

export type DocumentStatusDimensions = {
  approval: DocumentApprovalState;
  approvalLabel: DocumentApprovalLabel;
  extraction: ExtractionStatus;
  extractionLabel: ExtractionStatusLabel;
  verification: EvidenceVerificationState;
  verificationLabel: EvidenceVerificationLabel;
  operationalCompliance: OperationalComplianceDisplay;
  listDataCheck: string;
  missingPhysicalDocument: boolean;
  optionalDocumentNotProvided: boolean;
  missingRequiredPhotograph: boolean;
  existingDocumentWithoutOcr: boolean;
  existingDocumentWithPartialExtraction: boolean;
  missingRequiredInformation: boolean;
  missingOptionalInformation: boolean;
  unconfirmedInformation: boolean;
  confirmedInformation: boolean;
  incorrectDocumentType: boolean;
  expiredDocument: boolean;
};

export type StatusDimensionInput = {
  documentType: string;
  status?: string | null;
  fileUrl?: string | null;
  expiryDate?: string | null;
  fields?: FieldComparison[] | null;
  extractedAt?: string | null;
  classificationMismatch?: boolean;
  classifiedAs?: string | null;
  adminConfirmed?: boolean;
  officialStatus?: string | null;
  motDue?: MotOperatorDue | null;
  extractionFailed?: boolean;
  unsupportedStructure?: boolean;
  replacementRequested?: boolean;
};

const PHOTO_TYPES = new Set([
  "profile_photo",
  "vehicle_photo_exterior_front",
  "vehicle_photo_exterior_rear",
  "vehicle_photo_exterior_side",
  "vehicle_photo_interior",
  "vehicle_photo_interior_front",
  "vehicle_photo_interior_rear",
]);

const PHV_AUTHORITY_OPTIONAL = new Set(["vehicle_colour", "passenger_capacity", "grant_date", "restrictions"]);

const APPROVAL_LABELS: Record<DocumentApprovalState, DocumentApprovalLabel> = {
  not_provided: "Not provided",
  pending_review: "Pending review",
  approved: "Approved",
  rejected: "Rejected",
  replacement_requested: "Replacement requested",
};

const EXTRACTION_LABELS: Record<ExtractionStatus, ExtractionStatusLabel> = {
  not_extracted: "Not extracted",
  extracted: "Extracted",
  partially_extracted: "Partially extracted",
  extraction_failed: "Extraction failed",
  unsupported_structure: "Unsupported structure",
  document_type_mismatch: "Document type mismatch",
  not_applicable: "Not applicable",
};

const VERIFICATION_LABELS: Record<EvidenceVerificationState, EvidenceVerificationLabel> = {
  unconfirmed: "Unconfirmed",
  administrator_confirmed: "Administrator confirmed",
  partially_confirmed: "Partially confirmed",
  officially_verified: "Officially verified",
  official_verification_required: "Official verification required",
  conflicting_evidence: "Conflicting evidence",
};

function hasValue(value: string | null | undefined) {
  return Boolean(value && String(value).trim());
}

export function fieldRequirement(documentType: string, key: string): FieldRequirement {
  const standard = standardForDocumentType(documentType);
  if (!standard) return "optional";
  if (documentType === "phv_licence" && PHV_AUTHORITY_OPTIONAL.has(key)) return "authority_conditional";
  if (standard.operationallyCriticalFields.includes(key)) return "critical";
  if (standard.requiredFields.includes(key)) return "required";
  return "optional";
}

export function fieldHasAnyValue(field: FieldComparison) {
  return hasValue(field.operational) || hasValue(field.confirmed) || hasValue(field.declared) || hasValue(field.extracted) || hasValue(field.official);
}

function isExpired(expiryDate?: string | null) {
  return Boolean(expiryDate && expiryDate < londonTodayIso());
}

function approvalState(input: StatusDimensionInput): DocumentApprovalState {
  const status = (input.status || "").toLowerCase();
  if (input.replacementRequested || status === "replacement_requested") return "replacement_requested";
  if (!input.fileUrl || status === "missing") return "not_provided";
  if (status === "rejected") return "rejected";
  if (status === "approved") return "approved";
  return "pending_review";
}

function applicableFields(input: StatusDimensionInput) {
  return (input.fields || []).filter((field) => {
    if (field.notApplicable || field.reviewState === "NOT_APPLICABLE") return false;
    return fieldRequirement(input.documentType, field.key) !== "authority_conditional" || fieldHasAnyValue(field);
  });
}

function extractionStatus(input: StatusDimensionInput, hasFile: boolean): ExtractionStatus {
  if (!hasFile) return "not_applicable";
  if (PHOTO_TYPES.has(input.documentType) || !isStructuredDocumentType(input.documentType)) return "not_applicable";
  const identityPhotocard =
    input.documentType === "proof_of_identity" &&
    /driving[_ ]licence|photocard/.test(`${input.classifiedAs || ""}`.toLowerCase());
  if (input.classificationMismatch && !identityPhotocard) return "document_type_mismatch";
  if (input.unsupportedStructure) return "unsupported_structure";
  if (input.extractionFailed) return "extraction_failed";

  const fields = applicableFields(input);
  const extracted = fields.filter((field) => hasValue(field.extracted));
  const requiredOrCritical = fields.filter((field) => {
    const role = fieldRequirement(input.documentType, field.key);
    return role === "critical" || role === "required";
  });
  const extractedRequired = requiredOrCritical.filter((field) => hasValue(field.extracted) || hasValue(field.confirmed) || hasValue(field.declared));

  if (extracted.length === 0 && !input.extractedAt) return "not_extracted";
  if (extracted.length === 0 && input.extractedAt) {
    return requiredOrCritical.length > 0 ? "partially_extracted" : "extracted";
  }
  if (requiredOrCritical.length > 0 && extractedRequired.length < requiredOrCritical.length) {
    return extracted.length > 0 || input.extractedAt ? "partially_extracted" : "not_extracted";
  }
  if (extracted.length > 0 && extracted.length < fields.filter((field) => fieldRequirement(input.documentType, field.key) !== "optional").length) {
    return "partially_extracted";
  }
  return "extracted";
}

function verificationState(input: StatusDimensionInput, hasFile: boolean): EvidenceVerificationState {
  if (!hasFile) return "unconfirmed";
  const fields = applicableFields(input);
  if (fields.some((field) => field.conflict || field.matchStatus === "mismatch" || field.reviewState === "MISMATCH")) {
    return "conflicting_evidence";
  }
  const officialCount = fields.filter((field) => field.verified || hasValue(field.official)).length;
  if (officialCount > 0 && officialCount === fields.filter((field) => fieldHasAnyValue(field)).length && fields.some(fieldHasAnyValue)) {
    return "officially_verified";
  }
  if ((input.officialStatus || "").toLowerCase() === "required") return "official_verification_required";

  const confirmable = fields.filter((field) => {
    const role = fieldRequirement(input.documentType, field.key);
    return role === "critical" || role === "required" || fieldHasAnyValue(field);
  });
  const confirmed = confirmable.filter((field) => field.confirmedByAdmin && hasValue(field.confirmed));
  if (confirmable.length > 0 && confirmed.length === confirmable.length) return "administrator_confirmed";
  if (confirmed.length > 0 || input.adminConfirmed) return confirmed.length > 0 && confirmed.length < confirmable.length ? "partially_confirmed" : "administrator_confirmed";
  if (fields.some((field) => fieldHasAnyValue(field) && !field.confirmedByAdmin)) return "unconfirmed";
  return "unconfirmed";
}

function operationalCompliance(input: StatusDimensionInput, approval: DocumentApprovalState, expired: boolean): OperationalComplianceDisplay {
  if (approval === "not_provided") {
    return {
      source: "existing_document_assessment",
      infersFromOcrCompleteness: false,
      infersFromAdministratorApproval: false,
      label: "Not provided on the existing document assessment",
    };
  }
  if (expired) {
    return {
      source: "existing_document_assessment",
      infersFromOcrCompleteness: false,
      infersFromAdministratorApproval: false,
      label: "Expired on the existing document assessment",
    };
  }
  if (input.documentType === "mot_certificate" && input.motDue) {
    const due = input.motDue.operatorDue;
    const exempt = input.motDue.exempt ? "Exempt under current authority rule" : "Not exempt";
    const pending = !due && (input.motDue.needsRuleReview || input.motDue.needsDateCheck);
    return {
      source: "existing_document_assessment",
      infersFromOcrCompleteness: false,
      infersFromAdministratorApproval: false,
      label: due
        ? `Existing MOT assessment · operator deadline ${due.split("-").reverse().join("/")} · ${exempt}`
        : pending
          ? `Existing MOT assessment · operator deadline pending verification · ${exempt}`
          : `Existing MOT assessment · ${exempt}`,
    };
  }
  if (approval === "rejected" || approval === "replacement_requested") {
    return {
      source: "existing_document_assessment",
      infersFromOcrCompleteness: false,
      infersFromAdministratorApproval: false,
      label: "Rejected on the existing document assessment",
    };
  }
  if (approval === "pending_review") {
    return {
      source: "existing_document_assessment",
      infersFromOcrCompleteness: false,
      infersFromAdministratorApproval: false,
      label: "Pending review on the existing document assessment",
    };
  }
  return {
    source: "existing_document_assessment",
    infersFromOcrCompleteness: false,
    infersFromAdministratorApproval: false,
    label: "Uses the existing document approval and expiry assessment. OCR completeness does not decide operational compliance.",
  };
}

function listDataCheck(input: StatusDimensionInput, dimensions: Omit<DocumentStatusDimensions, "listDataCheck">) {
  if (dimensions.optionalDocumentNotProvided) return "Optional document not provided";
  if (dimensions.missingRequiredPhotograph) return "Required photograph not provided";
  if (dimensions.missingPhysicalDocument) return "Missing physical document";
  if (PHOTO_TYPES.has(input.documentType) && input.fileUrl) return "Photo present";
  if (dimensions.expiredDocument) return "Expired document";
  if (dimensions.incorrectDocumentType) return "Incorrect document type";
  if (dimensions.verification === "conflicting_evidence") return "Conflicting evidence";
  if (dimensions.existingDocumentWithoutOcr) return "Existing document without OCR";
  if (dimensions.existingDocumentWithPartialExtraction) return "Existing document with partial extraction";
  if (dimensions.missingRequiredInformation) return "Missing required information";
  if (dimensions.confirmedInformation && dimensions.missingOptionalInformation) return "Confirmed · optional information missing";
  if (dimensions.confirmedInformation) return "Confirmed information";
  if (dimensions.verification === "partially_confirmed") return "Partially confirmed";
  if (dimensions.unconfirmedInformation) return "Unconfirmed information";
  if (dimensions.missingOptionalInformation) return "Missing optional information";
  if (dimensions.approval === "approved") return dimensions.verificationLabel;
  return dimensions.extractionLabel;
}

export function resolveDocumentStatusDimensions(input: StatusDimensionInput): DocumentStatusDimensions {
  const hasFile = Boolean(input.fileUrl);
  const optional = standardForDocumentType(input.documentType)?.requirement === "optional";
  const requiredPhotograph = isRequiredPhotographType(input.documentType);
  const approval = approvalState(input);
  const expired = isExpired(input.expiryDate) || (input.status || "").toLowerCase() === "expired";
  const extraction = extractionStatus(input, hasFile);
  const verification = verificationState(input, hasFile);
  const fields = applicableFields(input);

  const missingRequiredPhotograph = !hasFile && requiredPhotograph;
  const missingPhysicalDocument = !hasFile && !optional && !requiredPhotograph;
  const optionalDocumentNotProvided = !hasFile && optional;
  const existingDocumentWithoutOcr = hasFile && extraction === "not_extracted";
  const existingDocumentWithPartialExtraction = hasFile && extraction === "partially_extracted";
  const photocardAcceptedForIdentity =
    input.documentType === "proof_of_identity" &&
    /driving[_ ]licence|photocard/.test(`${input.classifiedAs || ""}`.toLowerCase());
  const incorrectDocumentType =
    !photocardAcceptedForIdentity && (extraction === "document_type_mismatch" || Boolean(input.classificationMismatch));
  const expiredDocument = hasFile && expired;

  const missingRequiredInformation = false;
  const missingOptionalInformation =
    hasFile &&
    fields.some((field) => fieldRequirement(input.documentType, field.key) === "optional" && !fieldHasAnyValue(field));
  const confirmedInformation =
    hasFile && (verification === "administrator_confirmed" || verification === "officially_verified");
  const unconfirmedInformation =
    hasFile &&
    (verification === "unconfirmed" || verification === "partially_confirmed") &&
    fields.some(fieldHasAnyValue);

  const base = {
    approval,
    approvalLabel: (expired && hasFile ? "Expired" : APPROVAL_LABELS[approval]) as DocumentApprovalLabel,
    extraction,
    extractionLabel: EXTRACTION_LABELS[extraction],
    verification,
    verificationLabel: VERIFICATION_LABELS[verification],
    operationalCompliance: operationalCompliance(input, approval, expiredDocument),
    missingPhysicalDocument,
    optionalDocumentNotProvided,
    missingRequiredPhotograph,
    existingDocumentWithoutOcr,
    existingDocumentWithPartialExtraction,
    missingRequiredInformation,
    missingOptionalInformation,
    unconfirmedInformation,
    confirmedInformation,
    incorrectDocumentType,
    expiredDocument,
  };

  return {
    ...base,
    listDataCheck: listDataCheck(input, base),
  };
}

export function approvalLabel(state: DocumentApprovalState, expired = false): DocumentApprovalLabel {
  if (expired) return "Expired";
  return APPROVAL_LABELS[state];
}
