import { readableLicenceAuthority } from "@/lib/document-intelligence/authority";
import { londonDatePlusDays, londonTodayIso } from "@/lib/utils/uk-date";
import { getDriverAccountStatus } from "./account-status";
import { OPTIONAL_DRIVER_DOCUMENT_TYPES } from "./compliance.utils";
import { findDocumentForPhotoSlot, photoSlotForDocumentType } from "@/lib/document-intelligence/photo-slots";
import type { Driver, ProfilePhotoStatus } from "./drivers.types";

export const FLEET_DOCUMENT_POSITIONS = [
  "driving_licence",
  "proof_of_identity",
  "electronic_counterpart",
  "pco_licence",
  "bank_statement",
  "proof_of_address",
  "phv_licence",
  "mot_certificate",
  "insurance_certificate",
  "v5c_logbook",
  "vehicle_photo_exterior_front",
  "vehicle_photo_exterior_rear",
  "vehicle_photo_interior_front",
  "vehicle_photo_interior_rear",
] as const;

const DRIVER_POSITIONS = FLEET_DOCUMENT_POSITIONS.slice(0, 6);
const VEHICLE_PAPER_POSITIONS = FLEET_DOCUMENT_POSITIONS.slice(6, 10);
const PHOTO_POSITIONS = FLEET_DOCUMENT_POSITIONS.slice(10);

const DOCUMENT_LABELS: Record<string, string> = {
  driving_licence: "Driving Licence",
  proof_of_identity: "Proof of Identity",
  electronic_counterpart: "Electronic Counterpart",
  pco_licence: "PCO Licence",
  bank_statement: "Bank Statement",
  proof_of_address: "Proof of Address",
  phv_licence: "PHV Vehicle Licence",
  mot_certificate: "MOT Certificate",
  insurance_certificate: "Insurance Certificate",
  v5c_logbook: "V5C Logbook",
  vehicle_photo_exterior_front: "Exterior Front",
  vehicle_photo_exterior_rear: "Exterior Rear",
  vehicle_photo_interior_front: "Interior Front",
  vehicle_photo_interior_rear: "Interior Rear",
};

export type DriverLevel = "STANDARD" | "PREFERRED" | "VIP" | "ELITE";

type DocRow = {
  document_type: string | null;
  status: string | null;
  expiry_date: string | null;
};

function isExpired(doc: DocRow, today: string): boolean {
  if (doc.status === "expired") return true;
  return Boolean(doc.expiry_date && doc.expiry_date < today);
}

function isExpiring(doc: DocRow, today: string, soon: string): boolean {
  return Boolean(doc.expiry_date && doc.expiry_date >= today && doc.expiry_date <= soon);
}

export function displayAuthority(value: string | null | undefined): string | null {
  return readableLicenceAuthority(value);
}

export function authorityFilterBucket(value: string | null | undefined): "TfL" | "Hertsmere" | "Castle Point" | "Other" | "Unknown" {
  const displayed = displayAuthority(value);
  if (!displayed) return "Unknown";
  if (displayed === "TfL" || displayed === "Hertsmere" || displayed === "Castle Point") return displayed;
  return "Other";
}

export function formatAuthorityDisplay(
  driverAuthority: string | null | undefined,
  vehicleAuthority: string | null | undefined
): string[] {
  if (driverAuthority && vehicleAuthority && driverAuthority === vehicleAuthority) {
    return [driverAuthority];
  }
  if (driverAuthority && vehicleAuthority) {
    return [`Driver: ${driverAuthority}`, `Vehicle: ${vehicleAuthority}`];
  }
  if (driverAuthority) return [`Driver: ${driverAuthority}`, "Vehicle: missing"];
  if (vehicleAuthority) return ["Driver: missing", `Vehicle: ${vehicleAuthority}`];
  return ["Needs verification"];
}

export function normalizeDriverLevel(value: string | null | undefined): DriverLevel {
  const level = String(value || "").toUpperCase();
  if (level === "PREFERRED" || level === "VIP" || level === "ELITE") return level;
  return "STANDARD";
}

export function driverLevelLabel(level: DriverLevel): string {
  if (level === "PREFERRED") return "Preferred";
  if (level === "VIP") return "VIP";
  if (level === "ELITE") return "Elite";
  return "Standard";
}

export type DriverDocumentSummary = {
  documents_uploaded_count: number;
  documents_approved_count: number;
  documents_missing_count: number;
  documents_optional_missing_count: number;
  documents_expired_count: number;
  documents_pending_count: number;
  documents_rejected_count: number;
  documents_expiring_count: number;
  documents_exempt_count: number;
  documents_driver_uploaded: number;
  documents_vehicle_uploaded: number;
  documents_photo_uploaded: number;
  documents_photo_valid: number;
  documents_photo_required: number;
  documents_mandatory_applicable: number;
  documents_mandatory_valid: number;
  documents_total_positions: number;
  documents_summary_label: string;
  documents_missing_labels: string[];
  documents_optional_missing_labels: string[];
  documents_expired_labels: string[];
  documents_next_expiry: string | null;
  documents_ocr_issue_count: number;
  profile_photo_status: ProfilePhotoStatus | null;
};

const MANDATORY_PAPER_POSITIONS = [
  "driving_licence",
  "proof_of_identity",
  "pco_licence",
  "bank_statement",
  "proof_of_address",
  "phv_licence",
  "mot_certificate",
  "insurance_certificate",
  "v5c_logbook",
] as const;

export function buildDocumentSummary(input: {
  driverDocs: DocRow[];
  vehicleDocs: DocRow[];
  motExempt: boolean;
  motComplianceDue?: string | null;
  identitySatisfiedByLicence?: boolean;
  profilePhotoStatus?: ProfilePhotoStatus | null;
  ocrIssueCount?: number;
}): DriverDocumentSummary {
  const today = londonTodayIso();
  const soon = londonDatePlusDays(30);
  const driverByType = new Map(input.driverDocs.map((doc) => [doc.document_type || "", doc]));
  const vehicleByType = new Map(
    input.vehicleDocs.map((doc) => {
      if (doc.document_type === "mot_certificate" && input.motComplianceDue) {
        const dates = [doc.expiry_date, input.motComplianceDue].filter(Boolean) as string[];
        dates.sort();
        return [doc.document_type || "", { ...doc, expiry_date: dates[0] || input.motComplianceDue }];
      }
      return [doc.document_type || "", doc];
    })
  );
  const vehicleDocs = input.vehicleDocs;

  let uploaded = 0;
  let approved = 0;
  let missing = 0;
  let optionalMissing = 0;
  let expired = 0;
  let pending = 0;
  let rejected = 0;
  let expiring = 0;
  let exempt = 0;
  let driverUploaded = 0;
  let vehicleUploaded = 0;
  let photoUploaded = 0;
  const missingLabels: string[] = [];
  const optionalMissingLabels: string[] = [];
  const expiredLabels: string[] = [];
  const expiryDates: string[] = [];

  for (const type of FLEET_DOCUMENT_POSITIONS) {
    const optional = OPTIONAL_DRIVER_DOCUMENT_TYPES.has(type);
    const isExempt = type === "mot_certificate" && input.motExempt;
    const identityCoveredByLicence =
      type === "proof_of_identity" && input.identitySatisfiedByLicence === true && !driverByType.get("proof_of_identity");
    const photoSlot = photoSlotForDocumentType(type);
    const doc =
      driverByType.get(type) ||
      (photoSlot ? findDocumentForPhotoSlot(vehicleDocs, photoSlot) : vehicleByType.get(type));
    const label = DOCUMENT_LABELS[type] || type;
    if (isExempt) {
      exempt += 1;
      continue;
    }
    if (identityCoveredByLicence) {
      continue;
    }
    if (!doc) {
      if (optional) {
        optionalMissing += 1;
        optionalMissingLabels.push(label);
      } else {
        missing += 1;
        missingLabels.push(label);
      }
      continue;
    }
    uploaded += 1;
    if ((DRIVER_POSITIONS as readonly string[]).includes(type)) driverUploaded += 1;
    else if ((VEHICLE_PAPER_POSITIONS as readonly string[]).includes(type)) vehicleUploaded += 1;
    else if ((PHOTO_POSITIONS as readonly string[]).includes(type)) photoUploaded += 1;
    if (doc.expiry_date) expiryDates.push(doc.expiry_date);
    if (isExpired(doc, today)) {
      expired += 1;
      if (!optional) expiredLabels.push(label);
      continue;
    }
    if (doc.status === "rejected") {
      rejected += 1;
      continue;
    }
    if (doc.status === "approved") approved += 1;
    else pending += 1;
    if (isExpiring(doc, today, soon)) expiring += 1;
  }

  let summaryLabel = `${approved} approved`;
  if (missing > 0) summaryLabel = `${missing} mandatory missing`;
  else if (expired > 0) summaryLabel = `${expired} expired`;
  else if (rejected > 0) summaryLabel = `${rejected} rejected`;
  else if (pending > 0) summaryLabel = `${pending} pending`;
  else if (optionalMissing > 0) summaryLabel = `${optionalMissing} optional missing`;

  const nextExpiry = expiryDates.slice().sort()[0] || null;

  let mandatoryApplicable = 0;
  let mandatoryValid = 0;
  for (const type of MANDATORY_PAPER_POSITIONS) {
    if (type === "mot_certificate" && input.motExempt) continue;
    if (type === "proof_of_identity" && input.identitySatisfiedByLicence && !driverByType.get("proof_of_identity")) continue;
    mandatoryApplicable += 1;
    const doc = driverByType.get(type) || vehicleByType.get(type);
    if (!doc) continue;
    if (isExpired(doc, today)) continue;
    if (doc.status === "rejected" || doc.status !== "approved") continue;
    mandatoryValid += 1;
  }

  let photoValid = 0;
  for (const type of PHOTO_POSITIONS) {
    const photoSlot = photoSlotForDocumentType(type);
    const doc = photoSlot ? findDocumentForPhotoSlot(vehicleDocs, photoSlot) : vehicleByType.get(type);
    if (doc && doc.status === "approved" && !isExpired(doc, today)) photoValid += 1;
  }

  return {
    documents_uploaded_count: uploaded,
    documents_approved_count: approved,
    documents_missing_count: missing,
    documents_optional_missing_count: optionalMissing,
    documents_expired_count: expired,
    documents_pending_count: pending,
    documents_rejected_count: rejected,
    documents_expiring_count: expiring,
    documents_exempt_count: exempt,
    documents_driver_uploaded: driverUploaded,
    documents_vehicle_uploaded: vehicleUploaded,
    documents_photo_uploaded: photoUploaded,
    documents_photo_valid: photoValid,
    documents_photo_required: PHOTO_POSITIONS.length,
    documents_mandatory_applicable: mandatoryApplicable,
    documents_mandatory_valid: mandatoryValid,
    documents_total_positions: FLEET_DOCUMENT_POSITIONS.length,
    documents_summary_label: summaryLabel,
    documents_missing_labels: missingLabels,
    documents_optional_missing_labels: optionalMissingLabels,
    documents_expired_labels: expiredLabels,
    documents_next_expiry: nextExpiry,
    documents_ocr_issue_count: input.ocrIssueCount || 0,
    profile_photo_status: input.profilePhotoStatus ?? null,
  };
}

export function buildEligibilityDisplay(driver: Driver): {
  eligibility_label: string;
  eligibility_reasons: string[];
} {
  const reasons: string[] = [];
  const account = getDriverAccountStatus(driver);

  if (driver.fleet_job_eligibility === "Ready") {
    const reasons = ["Unified eligibility allows jobs."];
    if (driver.fleet_next_action) reasons.push(`Next action: ${driver.fleet_next_action}`);
    return { eligibility_label: "Ready", eligibility_reasons: reasons };
  }
  if (driver.fleet_job_eligibility === "Restricted" || driver.fleet_job_eligibility === "Not Eligible") {
    const reasons = [...(driver.fleet_restriction_reasons || [])];
    if (driver.fleet_next_action) reasons.push(`Next action: ${driver.fleet_next_action}`);
    if (driver.can_receive_jobs) {
      reasons.push("Legacy can_receive_jobs is still true on the installed-app flag. Live jobs follow Job Eligibility.");
    }
    return {
      eligibility_label: driver.fleet_job_eligibility,
      eligibility_reasons: reasons.length ? reasons : ["Unified eligibility does not allow jobs."],
    };
  }
  if (account === "pending") reasons.push("Driver approval pending.");
  if (account === "incomplete") reasons.push("Registration incomplete.");
  if (account === "suspended") reasons.push("Driver account is suspended.");
  if (account === "inactive") reasons.push("Driver account is inactive.");
  if ((driver.documents_expired_labels || []).length > 0) {
    for (const label of driver.documents_expired_labels || []) reasons.push(`${label} expired.`);
  } else if (driver.compliance_status === "expired") {
    reasons.push("Required documents expired.");
  }
  if ((driver.documents_missing_labels || []).length > 0) {
    for (const label of driver.documents_missing_labels || []) reasons.push(`Missing ${label}.`);
  } else if (driver.compliance_status === "missing") {
    reasons.push("Missing required driver document.");
  }
  if (driver.compliance_status === "no_vehicle" || driver.has_vehicle === false) {
    reasons.push("No associated vehicle.");
  }
  if (driver.fleet_restriction_reasons?.length) {
    for (const reason of driver.fleet_restriction_reasons) reasons.push(reason);
  }
  if (driver.fleet_next_action) reasons.push(`Next action: ${driver.fleet_next_action}`);
  if (reasons.length === 0) {
    reasons.push("Existing eligibility calculation does not allow jobs.");
  }

  let label = "Cannot Work";
  if (account === "pending" || account === "incomplete") label = "Needs Verification";
  else if (driver.compliance_status === "expired") label = "Expired Documents";
  else if (driver.compliance_status === "missing") label = "Missing Documents";
  else if (driver.compliance_status === "no_vehicle" || driver.has_vehicle === false) label = "No Vehicle";

  return { eligibility_label: label, eligibility_reasons: reasons };
}
