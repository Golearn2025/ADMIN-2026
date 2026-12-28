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
  section?: "vehicle" | "owner";
};

export type FieldComparison = {
  key: string;
  label: string;
  declared: FieldValue;
  extracted: FieldValue;
  confirmed: FieldValue;
  official: FieldValue;
  matchStatus: MatchStatus;
  section?: "vehicle" | "owner";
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
};

export type DocumentComplianceRecord = {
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
};

export type ComplianceSummary = {
  driverLicence: {
    number: FieldValue;
    authority: FieldValue;
    expiry: FieldValue;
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
