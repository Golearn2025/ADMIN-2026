import { londonToday, resolveMotOperatorDue } from "@/lib/compliance/mot-due";
import type { StructuredFields } from "./types";

export const AUTO_REVIEW_DOCUMENT_TYPES = [
  "driving_licence",
  "pco_licence",
  "phv_licence",
  "insurance_certificate",
  "mot_certificate",
] as const;

export type AutoReviewDocumentType = (typeof AUTO_REVIEW_DOCUMENT_TYPES)[number];

export const AUTO_REVIEW_MIN_CONFIDENCE = 0.9;

export type AutoReviewDecision = {
  action: "approve" | "manual" | "skip";
  reason: string;
  expiryDate: string | null;
};

export type AutoReviewInput = {
  documentType: string;
  status: string | null;
  confidence: number | null;
  extracted: StructuredFields;
  knownLicenceNumber?: string | null;
  knownSurname?: string | null;
  knownDateOfBirth?: string | null;
  vehiclePlate?: string | null;
  classificationMismatch?: boolean;
  driverAuthority?: string | null;
  vehicleAuthority?: string | null;
  firstRegistrationDate?: string | null;
  licenceGrantDate?: string | null;
  today?: string;
};

export function isAutoReviewDocumentType(value: string): value is AutoReviewDocumentType {
  return (AUTO_REVIEW_DOCUMENT_TYPES as readonly string[]).includes(value);
}

export function normalizeIdentity(value: string | null | undefined): string | null {
  const text = String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  return text || null;
}

function isoDate(value: string | null | undefined): string | null {
  const day = String(value || "").trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
}

function field(fields: StructuredFields, key: string): string | null {
  const value = fields[key];
  return value == null || value === "" ? null : String(value);
}

function insuranceCoversPlate(covered: string | null, plate: string): boolean {
  const haystack = normalizeIdentity(covered);
  return Boolean(haystack && haystack.includes(plate));
}

export function decideDocumentAutoReview(input: AutoReviewInput): AutoReviewDecision {
  if (!isAutoReviewDocumentType(input.documentType)) {
    return {
      action: "skip",
      reason: "This document type stays on manual review.",
      expiryDate: null,
    };
  }

  if (input.classificationMismatch) {
    return {
      action: "manual",
      reason: "The uploaded file does not match the selected document type.",
      expiryDate: isoDate(field(input.extracted, "expiry_date")),
    };
  }

  if (input.status && input.status !== "pending") {
    return {
      action: "skip",
      reason: "Only pending documents are reviewed automatically.",
      expiryDate: isoDate(field(input.extracted, "expiry_date")),
    };
  }

  const today = isoDate(input.today) || londonToday();
  const expiryDate = isoDate(field(input.extracted, "expiry_date"));
  if (!expiryDate) {
    return {
      action: "manual",
      reason: "The expiry date could not be read from the document.",
      expiryDate: null,
    };
  }

  if ((input.confidence ?? 0) < AUTO_REVIEW_MIN_CONFIDENCE) {
    return {
      action: "manual",
      reason: "The document scan is not clear enough for automatic approval.",
      expiryDate,
    };
  }

  if (input.documentType === "mot_certificate") {
    const plate = normalizeIdentity(input.vehiclePlate);
    const extractedPlate = normalizeIdentity(field(input.extracted, "vehicle_registration"));
    if (!plate) {
      return { action: "manual", reason: "The current vehicle registration is missing.", expiryDate };
    }
    if (!extractedPlate) {
      return { action: "manual", reason: "The MOT registration could not be read.", expiryDate };
    }
    if (extractedPlate !== plate) {
      return {
        action: "manual",
        reason: "The MOT registration does not match the current vehicle.",
        expiryDate,
      };
    }

    const motDue = resolveMotOperatorDue({
      driverAuthority: input.driverAuthority,
      vehicleAuthority: input.vehicleAuthority,
      testDate: field(input.extracted, "test_date"),
      certificateExpiry: expiryDate,
      firstRegistrationDate: input.firstRegistrationDate,
      licenceGrantDate: input.licenceGrantDate || field(input.extracted, "grant_date"),
      today,
    });
    if (motDue.needsDateCheck || !motDue.complianceDue) {
      return {
        action: "manual",
        reason: "The MOT operator due date cannot be calculated yet.",
        expiryDate,
      };
    }
    if (motDue.complianceDue < today) {
      return {
        action: "manual",
        reason: "The MOT is already due under the operator rule.",
        expiryDate,
      };
    }
    return {
      action: "approve",
      reason: "MOT dates and registration match the operator rule.",
      expiryDate,
    };
  }

  if (expiryDate < today) {
    return {
      action: "manual",
      reason: "The document is already expired.",
      expiryDate,
    };
  }

  if (input.documentType === "phv_licence" || input.documentType === "insurance_certificate") {
    const plate = normalizeIdentity(input.vehiclePlate);
    const extractedPlate =
      input.documentType === "phv_licence"
        ? normalizeIdentity(field(input.extracted, "vehicle_registration"))
        : field(input.extracted, "covered_vehicle_registrations");
    if (!plate) {
      return { action: "manual", reason: "The current vehicle registration is missing.", expiryDate };
    }
    if (!extractedPlate) {
      return {
        action: "manual",
        reason: "The vehicle registration could not be read from the document.",
        expiryDate,
      };
    }
    const matches =
      input.documentType === "insurance_certificate"
        ? insuranceCoversPlate(extractedPlate, plate)
        : extractedPlate === plate;
    if (!matches) {
      return {
        action: "manual",
        reason: "The document registration does not match the current vehicle.",
        expiryDate,
      };
    }
  }

  const hireAndReward = String(field(input.extracted, "hire_and_reward") || "").toLowerCase();
  if (input.documentType === "insurance_certificate" && hireAndReward !== "yes" && hireAndReward !== "true") {
    return {
      action: "manual",
      reason: "Hire and Reward cover could not be established from the certificate alone.",
      expiryDate,
    };
  }

  if (input.documentType === "driving_licence" || input.documentType === "pco_licence" || input.documentType === "phv_licence") {
    const knownLicence = normalizeIdentity(input.knownLicenceNumber);
    const extractedLicence = normalizeIdentity(field(input.extracted, "licence_number"));
    if (!extractedLicence) {
      return {
        action: "manual",
        reason: "The licence number could not be read from the document.",
        expiryDate,
      };
    }
    if (knownLicence && knownLicence !== extractedLicence) {
      return {
        action: "manual",
        reason: "The licence number does not match the number already on file.",
        expiryDate,
      };
    }
  }

  const knownSurname = normalizeIdentity(input.knownSurname);
  const extractedSurname = normalizeIdentity(field(input.extracted, "surname"));
  if (knownSurname && extractedSurname && knownSurname !== extractedSurname) {
    return {
      action: "manual",
      reason: "The surname on the document does not match the driver record.",
      expiryDate,
    };
  }

  const knownDob = isoDate(input.knownDateOfBirth);
  const extractedDob = isoDate(field(input.extracted, "date_of_birth"));
  if (knownDob && extractedDob && knownDob !== extractedDob) {
    return {
      action: "manual",
      reason: "The date of birth on the document does not match the driver record.",
      expiryDate,
    };
  }

  return {
    action: "approve",
    reason: "Expiry, identity and vehicle checks passed.",
    expiryDate,
  };
}
