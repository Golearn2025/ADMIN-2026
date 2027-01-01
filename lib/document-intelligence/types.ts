import type { Dossier } from "@/lib/compliance/dossier";
import type { DriverReview, ReviewIssue } from "@/lib/compliance/review-engine";
import type { ClassificationReview } from "./classification-review";
import type { FieldReconciliation } from "./reconciliation";

export const DATA_LAYERS = [
  "declared",
  "ocr_extracted",
  "admin_confirmed",
  "officially_verified",
] as const;

export type DataLayer = (typeof DATA_LAYERS)[number];

export const STRUCTURED_DOCUMENT_TYPES = [
  "pco_licence",
  "driving_licence",
  "phv_licence",
  "insurance_certificate",
  "mot_certificate",
  "v5c_logbook",
  "operator_licence",
  "proof_of_identity",
  "proof_of_address",
  "bank_statement",
  "electronic_counterpart",
  "hire_agreement",
] as const;

export type StructuredDocumentType = (typeof STRUCTURED_DOCUMENT_TYPES)[number];

export const OCR_DOCUMENT_TYPES = [
  "pco_licence",
  "driving_licence",
  "phv_licence",
  "insurance_certificate",
  "mot_certificate",
  "v5c_logbook",
  "operator_licence",
] as const;

export type MatchStatus = "match" | "mismatch" | "accepted" | "not_checked" | "missing";

export type DocumentEntityType = "driver_document" | "vehicle_document" | "operator_licence";

export type FieldValue = string | null;

export type StructuredFields = Record<string, FieldValue>;

export type FieldDefinition = {
  key: string;
  label: string;
  kind: "text" | "date" | "boolean" | "authority";
  existingColumn?: "licence_number" | "issuing_authority" | "expiry_date";
  section?: "vehicle" | "owner" | "identity" | "coverage" | "validity";
};

export type FieldComparison = {
  key: string;
  label: string;
  declared: FieldValue;
  extracted: FieldValue;
  confirmed: FieldValue;
  official: FieldValue;
  matchStatus: MatchStatus;
  section?: "vehicle" | "owner" | "identity" | "coverage" | "validity";
  operational?: FieldValue;
  operationalSource?: "declared" | "ocr_extracted" | "admin_confirmed" | "officially_verified" | "legacy_column" | null;
  proposal?: FieldValue;
  verified?: boolean;
  confirmedByAdmin?: boolean;
  conflict?: boolean;
  staleOfficial?: boolean;
  missing?: boolean;
  reviewRequired?: boolean;
  legitimateDifference?: boolean;
  reviewState?:
    | "MATCH"
    | "MISMATCH"
    | "MISSING"
    | "UNCONFIRMED"
    | "CONFIRMED"
    | "OFFICIALLY_VERIFIED"
    | "NOT_APPLICABLE"
    | "NEEDS_REVIEW";
  notApplicable?: boolean;
  hiddenFromReview?: boolean;
  mismatchReason?: string | null;
  evidencePage?: number | null;
  ocrConfidence?: number | null;
  reconciliation?: FieldReconciliation;
};

export type MotOperatorDue = {
  authority: string;
  rule: string;
  testDate: string | null;
  certificateExpiry: string | null;
  firstRegistrationDate: string | null;
  operatorDue: string | null;
  complianceDue: string | null;
  exempt: boolean;
  needsDateCheck: boolean;
  needsRuleReview?: boolean;
  licenceGrantDate?: string | null;
  exemptionUntil?: string | null;
  exemptionReason?: string | null;
  evidenceSource?: string | null;
  secondMotDue?: string | null;
  secondMotCompleted?: boolean;
};

export type DocumentReviewSummary = {
  classification: ClassificationReview | null;
  exempt: boolean;
  dataQuality: string;
  operational: string;
  blockers: ReviewIssue[];
  quality: ReviewIssue[];
};

export type DocumentComplianceRecord = {
  review?: DocumentReviewSummary | null;
  entityType: DocumentEntityType;
  documentId: string | null;
  documentType: string;
  driverId: string;
  vehicleId: string | null;
  status: string | null;
  fileUrl: string | null;
  mimeType: string | null;
  declaredExpiry: string | null;
  fields: FieldComparison[];
  adminConfirmed: boolean;
  confirmedAt: string | null;
  officialStatus: string | null;
  lastVerificationDate: string | null;
  extractedAt: string | null;
  sourceDocumentId: string | null;
  ocrConfidence: number | null;
  classificationMismatch?: boolean;
  classifiedAs?: string | null;
  motDue?: MotOperatorDue | null;
  autoReviewStatus?: string | null;
  autoReviewReason?: string | null;
  identitySatisfiedByDrivingLicence?: boolean;
  identityAlternativeEvidence?: {
    evidenceSource: string;
    verificationState: string;
    reason: string;
    autoApprove: false;
    requestReplacement: false;
  } | null;
  supportingEvidenceReview?: {
    kind: string;
    evidenceSource: string;
    verificationState: string;
    reason: string;
    autoAccept: false;
    autoReject: false;
    autoApprove: false;
    requestReplacement: false;
  } | null;
  statusDimensions?: {
    approval: string;
    approvalLabel: string;
    extraction: string;
    extractionLabel: string;
    verification: string;
    verificationLabel: string;
    operationalCompliance: {
      source: "existing_document_assessment";
      infersFromOcrCompleteness: false;
      infersFromAdministratorApproval: false;
      label: string;
    };
    listDataCheck: string;
  } | null;
  vehicleContext?: {
    plate?: string | null;
    make?: string | null;
    model?: string | null;
    modelId?: string | null;
    year?: number | null;
    colour?: string | null;
    categoryLabel?: string | null;
  } | null;
  v5cReview?: {
    derivedCategory: {
      modelId: string;
      modelLabel: string;
      categoryId: string;
      categoryLabel: string;
      electric: boolean;
      printedOnV5c: false;
    } | null;
    declaredYear: number | null;
    declaredYearIsExtractedV5cField: false;
    commercialCategoryPrintedOnV5c: false;
    firstRegistrationDate: string | null;
    manufactureYear: string | null;
    keeperDiffers: boolean;
    keeperIsAutomaticFailure: false;
    v5cIsProofOfOwnership: false;
    hireAgreementRequiredBecauseKeeperDiffers: false;
    identityPresent: number;
    identityRequired: number;
    keeperSectionNeedsReview: boolean;
    missingRequiredPages: boolean;
    discrepancies: Array<{ code: string; message: string; fieldKey: string | null }>;
    comparison?: {
      registration: {
        declared: string | null;
        v5c: string | null;
        phv: string | null;
        mot: string | null;
        insurance: string | null;
      };
      make: {
        declared: string | null;
        v5c: string | null;
        phv: string | null;
        mot: string | null;
      };
      declaredModel: string | null;
      extractedModel: string | null;
      catalogueModel: string | null;
      colour: {
        declared: string | null;
        v5c: string | null;
        phv: string | null;
      };
      declaredYear: number | null;
      manufactureYear: string | null;
      firstRegistrationDate: string | null;
      keeper: {
        v5cNamePresent: boolean;
        differsFromDriver: boolean;
        addressPresent: boolean;
        automaticFailure: false;
      };
      unavailableOcrIsNotConfirmedDiscrepancy: true;
      silentOverwrite: false;
    };
  } | null;
};

export type ComplianceSummary = {
  driverLicence: {
    number: FieldValue;
    authority: FieldValue;
    expiry: FieldValue;
    fullName: FieldValue;
    forenames: FieldValue;
    surname: FieldValue;
  };
  vehicleLicence: {
    number: FieldValue;
    authority: FieldValue;
    registration: FieldValue;
    make: FieldValue;
    expiry: FieldValue;
  };
  operatorLicence: {
    number: FieldValue;
    authority: FieldValue;
    holderName: FieldValue;
    expiry: FieldValue;
    required: false;
  };
};

export type DvlaCheckPublic = {
  id: string;
  documentId: string | null;
  codeExpiresAt: string;
  usedAt: string | null;
  verificationDate: string | null;
  verificationResult: string | null;
  createdAt: string;
  expired: boolean;
  used: boolean;
};

export type TflReportField = {
  key: string;
  label: string;
  value: FieldValue;
  missing: boolean;
};

export type TflWeeklyDriverRecord = {
  driverId: string;
  included: true;
  fields: TflReportField[];
  errors: string[];
};

export type TflWeeklyVehicleRecord = {
  vehicleId: string;
  driverId: string;
  included: true;
  fields: TflReportField[];
  errors: string[];
};

export type JourneyLicenceSnapshot = {
  bookingId: string;
  capturedAt: string;
  driverId: string;
  assignedVehicleId: string | null;
  operationType: "direct_tfl" | "licensed_subcontract";
  driverLicenceNumber: FieldValue;
  driverForename: FieldValue;
  driverSurname: FieldValue;
  vehicleRegistration: FieldValue;
  vehicleMake: FieldValue;
  vehicleLicenceNumber: FieldValue;
  operatorLicenceNumber: FieldValue;
  licenceValidAtJourney: boolean | null;
  missingDataErrors: string[];
};

export type DriverCompliancePayload = {
  dossier?: Dossier;
  review?: DriverReview;
  driverId: string;
  driverName?: string | null;
  phone?: string | null;
  notifyItems?: Array<{ key: string; message: string }>;
  whatsappMessage?: string | null;
  summary: ComplianceSummary;
  documents: DocumentComplianceRecord[];
  dvlaChecks: DvlaCheckPublic[];
  tflWeeklyDrivers: TflWeeklyDriverRecord;
  tflWeeklyVehicles: TflWeeklyVehicleRecord[];
  ocrEnabled: boolean;
};
