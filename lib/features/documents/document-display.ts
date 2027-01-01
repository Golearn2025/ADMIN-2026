import { canonicalAuthority } from "@/lib/document-intelligence/authority-catalogue";
import {
  DRIVER_DOC_LABELS,
  OPTIONAL_DRIVER_DOCUMENT_TYPES,
  OPTIONAL_VEHICLE_DOCUMENT_TYPES,
  VEHICLE_DOC_LABELS,
  VEHICLE_PHOTO_LABELS,
} from "@/lib/features/drivers/compliance.utils";
import { formatUkDate, londonTodayIso } from "@/lib/utils/uk-date";
import type { DocumentComplianceRecord, FieldComparison, StructuredFields } from "@/lib/document-intelligence/types";
import { compareFieldLayers } from "@/lib/document-intelligence/comparison";
import { emptyFieldsForType } from "@/lib/document-intelligence/field-catalog";
import {
  resolveDocumentStatusDimensions,
  type StatusDimensionInput,
} from "@/lib/document-intelligence/document-status-dimensions";
import {
  isOptionalDocumentType,
  isPhotographStandardType,
  isRequiredPhotographType,
} from "@/lib/document-intelligence/document-standards";
import { REQUIRED_VEHICLE_PHOTO_SLOTS } from "@/lib/document-intelligence/photo-slots";

export const DOCUMENT_LABELS: Record<string, string> = {
  profile_photo: "Profile Photo",
  ...DRIVER_DOC_LABELS,
  ...VEHICLE_DOC_LABELS,
  pco_licence: "PCO Driver Licence",
  phv_licence: "PHV Vehicle Licence",
};

export const DRIVER_DOCUMENT_ORDER = [
  "profile_photo",
  "driving_licence",
  "electronic_counterpart",
  "proof_of_identity",
  "proof_of_address",
  "bank_statement",
  "pco_licence",
] as const;

export const VEHICLE_DOCUMENT_ORDER = [
  "phv_licence",
  "mot_certificate",
  "insurance_certificate",
  "v5c_logbook",
  "hire_agreement",
] as const;

export const VEHICLE_PHOTO_ORDER = [...REQUIRED_VEHICLE_PHOTO_SLOTS] as const;

const NO_EXPIRY_TYPES = new Set([
  "profile_photo",
  "proof_of_identity",
  "proof_of_address",
  "bank_statement",
  "v5c_logbook",
  "hire_agreement",
  "electronic_counterpart",
  ...Object.keys(VEHICLE_PHOTO_LABELS),
]);

export function documentLabel(type: string) {
  return DOCUMENT_LABELS[type] || type.replace(/_/g, " ");
}

export function documentHasExpiry(type: string) {
  return !NO_EXPIRY_TYPES.has(type);
}

export function isOptionalDocument(type: string) {
  if (isRequiredPhotographType(type)) return false;
  return (
    isOptionalDocumentType(type) ||
    OPTIONAL_DRIVER_DOCUMENT_TYPES.has(type) ||
    OPTIONAL_VEHICLE_DOCUMENT_TYPES.has(type)
  );
}

export function isRequiredPhotograph(type: string) {
  return isRequiredPhotographType(type);
}

export function fieldText(
  fields: StructuredFields | FieldComparison[] | null | undefined,
  key: string
): string | null {
  if (!fields) return null;
  if (Array.isArray(fields)) {
    const field = fields.find((item) => item.key === key);
    const value = field?.operational || field?.confirmed || field?.declared || field?.proposal || field?.extracted || null;
    return value?.trim() || null;
  }
  const value = fields[key];
  return value?.trim() || null;
}

/** Only a recognised authority is shown. Unrecognised text stays visible in the review workspace. */
function authorityText(type: string, fields: StructuredFields | FieldComparison[] | null | undefined, fallback?: string | null) {
  const field = Array.isArray(fields) ? fields.find((item) => item.key === "issuing_authority") : undefined;
  const raw = field?.reconciliation ? field.reconciliation.authoritative || field.confirmed || field.declared : fieldText(fields, "issuing_authority") || fallback;
  if (!raw) return null;
  if (type === "operator_licence") return raw;
  return canonicalAuthority(raw, type) || "Authority not recognised";
}

export function statusDimensionsFromRow(input: StatusDimensionInput) {
  return resolveDocumentStatusDimensions(input);
}

function joinParts(parts: Array<string | null | undefined>) {
  const text = parts.map((part) => part?.trim()).filter(Boolean).join(" · ");
  return text || "—";
}

function maskAccount(value: string | null) {
  if (!value) return null;
  const digits = value.replace(/\s+/g, "");
  if (digits.length <= 4) return digits;
  return `•••• ${digits.slice(-4)}`;
}

export function keyInformation(input: {
  documentType: string;
  licenceNumber?: string | null;
  issuingAuthority?: string | null;
  vehiclePlate?: string | null;
  fields?: StructuredFields | FieldComparison[] | null;
  motTestDate?: string | null;
  motCertificateExpiry?: string | null;
  motOperatorDue?: string | null;
  uploaded?: boolean;
}): string {
  const fields = input.fields;
  const type = input.documentType;
  if (type === "driving_licence") {
    return joinParts([
      fieldText(fields, "licence_number") || input.licenceNumber,
      authorityText(type, fields, input.issuingAuthority),
    ]);
  }
  if (type === "pco_licence" || type === "phv_licence") {
    return joinParts([
      fieldText(fields, "licence_number") || input.licenceNumber,
      authorityText(type, fields, input.issuingAuthority),
      type === "phv_licence"
        ? fieldText(fields, "vehicle_registration") || input.vehiclePlate
        : null,
    ]);
  }
  if (type === "proof_of_identity") {
    return joinParts([
      fieldText(fields, "document_type") || fieldText(fields, "identity_document_type"),
      fieldText(fields, "full_name") ||
        [fieldText(fields, "forenames"), fieldText(fields, "surname")].filter(Boolean).join(" ") ||
        null,
    ]);
  }
  if (type === "proof_of_address") {
    return joinParts([
      fieldText(fields, "full_name") || fieldText(fields, "name"),
      fieldText(fields, "postcode"),
    ]);
  }
  if (type === "bank_statement") {
    return joinParts([
      fieldText(fields, "account_holder") || fieldText(fields, "full_name"),
      maskAccount(fieldText(fields, "account_identifier") || fieldText(fields, "account_number")),
    ]);
  }
  if (type === "mot_certificate") {
    return joinParts([
      input.motTestDate ? `Test ${formatUkDate(input.motTestDate)}` : fieldText(fields, "test_date") ? `Test ${formatUkDate(fieldText(fields, "test_date"))}` : null,
      input.motCertificateExpiry
        ? `Certificate ${formatUkDate(input.motCertificateExpiry)}`
        : fieldText(fields, "expiry_date")
          ? `Certificate ${formatUkDate(fieldText(fields, "expiry_date"))}`
          : null,
      input.motOperatorDue
        ? `Operator due ${formatUkDate(input.motOperatorDue)}`
        : input.motCertificateExpiry
          ? "Operator due Pending verification"
          : null,
    ]);
  }
  if (type === "insurance_certificate") {
    const hire = fieldText(fields, "hire_and_reward");
    return joinParts([
      fieldText(fields, "insurance_provider"),
      fieldText(fields, "covered_vehicle_registrations") || input.vehiclePlate,
      hire ? `Hire & Reward ${hire}` : null,
    ]);
  }
  if (type === "v5c_logbook") {
    return joinParts([
      fieldText(fields, "vehicle_registration") || input.vehiclePlate,
      fieldText(fields, "first_registration_date")
        ? formatUkDate(fieldText(fields, "first_registration_date"))
        : null,
      fieldText(fields, "vehicle_make"),
      fieldText(fields, "vehicle_model"),
      fieldText(fields, "vehicle_colour"),
      fieldText(fields, "fuel_type"),
    ]);
  }
  if (type === "electronic_counterpart") {
    return joinParts([
      fieldText(fields, "licence_number"),
      input.uploaded ? "Optional · Uploaded" : "Optional · Not uploaded",
    ]);
  }
  if (type === "hire_agreement") {
    return joinParts([
      fieldText(fields, "vehicle_registration"),
      input.uploaded ? "Optional · Uploaded" : "Optional · Not uploaded",
    ]);
  }
  if (type === "profile_photo" || type in VEHICLE_PHOTO_LABELS) {
    return input.uploaded ? "Required photograph · Uploaded" : "Required photograph · Not uploaded";
  }
  return joinParts([
    fieldText(fields, "licence_number") || input.licenceNumber,
    authorityText(type, fields, input.issuingAuthority),
  ]);
}

export function expiryDisplay(input: {
  documentType: string;
  expiryDate?: string | null;
  motOperatorDue?: string | null;
  motCertificateExpiry?: string | null;
}) {
  if (input.documentType === "mot_certificate") {
    const due = input.motOperatorDue;
    const certificate = input.motCertificateExpiry || input.expiryDate;
    if (!due && !certificate) return "Pending verification";
    if (due && certificate && due !== certificate) {
      return `${formatUkDate(due)} · cert ${formatUkDate(certificate)}`;
    }
    if (!due && certificate) return `Pending verification · cert ${formatUkDate(certificate)}`;
    return formatUkDate(due);
  }
  if (!documentHasExpiry(input.documentType)) return "No expiry";
  return input.expiryDate ? formatUkDate(input.expiryDate) : "—";
}

export function documentStatusLabel(status: string | null | undefined, expiryDate?: string | null) {
  if (!status || status === "missing") return "Not provided";
  if (status === "replacement_requested") return "Replacement requested";
  if (status === "rejected") return "Rejected";
  if (status === "expired" || (expiryDate && expiryDate < londonTodayIso())) return "Expired";
  if (status === "approved") return "Approved";
  if (status === "pending" || status === "needs_review") return "Needs Review";
  return status;
}

export function documentStatusTone(label: string): "success" | "warning" | "error" | "neutral" {
  if (label === "Approved") return "success";
  if (label === "Pending review" || label === "Needs review") return "warning";
  if (label === "Not provided" || label === "Missing") return "neutral";
  return "error";
}

export function dataCheckLabel(
  record?: DocumentComplianceRecord | StatusDimensionInput | null,
  fields?: FieldComparison[] | null
) {
  const input: StatusDimensionInput = {
    documentType: record && "documentType" in record ? record.documentType : "",
    status: record && "status" in record ? record.status : null,
    fileUrl: record && "fileUrl" in record ? record.fileUrl : null,
    expiryDate:
      record && "declaredExpiry" in record
        ? record.declaredExpiry
        : record && "expiryDate" in record
          ? record.expiryDate
          : null,
    fields: fields || (record && "fields" in record ? record.fields : null),
    extractedAt: record && "extractedAt" in record ? record.extractedAt : null,
    classificationMismatch: record && "classificationMismatch" in record ? record.classificationMismatch : undefined,
    classifiedAs: record && "classifiedAs" in record ? record.classifiedAs : null,
    adminConfirmed: record && "adminConfirmed" in record ? record.adminConfirmed : undefined,
    officialStatus: record && "officialStatus" in record ? record.officialStatus : null,
    motDue: record && "motDue" in record ? record.motDue : null,
  };
  if (record && "review" in record && record.review) return record.review.dataQuality;
  if (!input.documentType && !(fields || []).length) return "—";
  return resolveDocumentStatusDimensions(input).listDataCheck;
}

export function needsReview(status: string | null | undefined, expiryDate?: string | null) {
  const label = documentStatusLabel(status, expiryDate);
  return (
    label === "Pending review" ||
    label === "Needs review" ||
    label === "Rejected" ||
    label === "Replacement requested" ||
    label === "Expired" ||
    label === "Not provided" ||
    label === "Missing"
  );
}

export function fallbackComplianceRecord(input: {
  driverId: string;
  documentId: string | null;
  documentType: string;
  entityType: DocumentComplianceRecord["entityType"];
  vehicleId?: string | null;
  status?: string | null;
  fileUrl?: string | null;
  expiryDate?: string | null;
}): DocumentComplianceRecord {
  const fields = compareFieldLayers({
    documentType: input.documentType,
    declared: emptyFieldsForType(input.documentType),
    extracted: emptyFieldsForType(input.documentType),
    confirmed: emptyFieldsForType(input.documentType),
    official: emptyFieldsForType(input.documentType),
  });
  return {
    entityType: input.entityType,
    documentId: input.documentId,
    documentType: input.documentType,
    driverId: input.driverId,
    vehicleId: input.vehicleId ?? null,
    status: input.status ?? null,
    fileUrl: input.fileUrl ?? null,
    mimeType: null,
    declaredExpiry: input.expiryDate ?? null,
    fields,
    adminConfirmed: false,
    confirmedAt: null,
    officialStatus: null,
    lastVerificationDate: null,
    extractedAt: null,
    sourceDocumentId: null,
    ocrConfidence: null,
    statusDimensions: resolveDocumentStatusDimensions({
      documentType: input.documentType,
      status: input.status,
      fileUrl: input.fileUrl,
      expiryDate: input.expiryDate,
      fields,
    }),
  };
}
