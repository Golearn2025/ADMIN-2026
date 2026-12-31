import { londonToday, resolveMotOperatorDue } from "@/lib/compliance/mot-due";
import { normalizeIdentity } from "./auto-review";
import { authorityMatchStatus, normalizeLicenceAuthority } from "./authority";
import { policyForDocumentType, type AutoApprovalLane } from "./auto-approval-matrix";
import { looksUnreadable, normalizeDateValue, normalizeRegistration, normaliseComparable } from "./normalize";
import { addressesCompatible } from "./shadow/compare";
import type { ExceptionCategory, ShadowException } from "./shadow/types";
import type { StructuredFields } from "./types";

export type AutoApprovalContext = {
  documentId: string;
  documentType: string;
  status: string | null;
  template: string | null;
  classifiedAs: string | null;
  classificationMismatch: boolean;
  ocrFields: StructuredFields;
  declaredFields: StructuredFields;
  confirmedFields: StructuredFields;
  exceptions: ShadowException[];
  profileSurname: string | null;
  profileForenames: string | null;
  profileDateOfBirth: string | null;
  profileAddress: string | null;
  profilePostcode: string | null;
  driverLicenceNumber: string | null;
  driverAuthority: string | null;
  vehicleAuthority: string | null;
  vehiclePlate: string | null;
  firstRegistrationDate: string | null;
  licenceGrantDate: string | null;
  declaredVehicleYear: string | null;
  drivingLicenceSatisfiesIdentity: boolean;
  today?: string;
};

export type AutoApprovalEvaluation = {
  documentId: string;
  documentType: string;
  lane: AutoApprovalLane;
  autoApprovable: boolean;
  officialVerificationOutstanding: boolean;
  reasons: string[];
  normalizedFields: string[];
  pending: boolean;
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

const DRIVER_EXCEPTION_CATEGORIES = new Set<ExceptionCategory>([
  "wrong_document",
  "missing_page",
  "unreadable_document",
]);

function field(fields: StructuredFields | null | undefined, key: string): string | null {
  const value = fields?.[key];
  if (value == null) return null;
  const text = String(value).trim();
  return text ? text : null;
}

function isoDate(value: string | null): string | null {
  if (!value) return null;
  return normalizeDateValue(value) || (/^\d{4}-\d{2}-\d{2}$/.test(value.slice(0, 10)) ? value.slice(0, 10) : null);
}

function comparable(value: string | null, key: string): string | null {
  if (!value) return null;
  if (key === "licence_number" || key === "check_code" || key === "policy_number" || key === "certificate_number") {
    return normalizeIdentity(value);
  }
  return normaliseComparable(value, key);
}

function namesCompatible(left: string | null, right: string | null): boolean {
  const a = comparable(left, "surname");
  const b = comparable(right, "surname");
  return Boolean(a && b && (a === b || a.includes(b) || b.includes(a)));
}

function hireAndRewardEstablished(fields: StructuredFields): boolean {
  const flag = String(field(fields, "hire_and_reward") || "").toLowerCase();
  if (flag === "yes" || flag === "true" || flag === "1") return true;
  const use = `${field(fields, "permitted_use") || ""} ${field(fields, "restrictions") || ""}`.toLowerCase();
  return /hire\s*(and|&)\s*reward|private hire|phv/.test(use);
}

function insuranceCoversPlate(covered: string | null, plate: string | null): boolean {
  if (!covered || !plate) return false;
  const haystack = normalizeRegistration(covered);
  return haystack.includes(normalizeRegistration(plate));
}

function motPassed(result: string | null): boolean {
  return Boolean(result && /pass/i.test(result));
}

function templateOf(input: AutoApprovalContext): string {
  return String(input.template || "").trim();
}

function photocardIdentityAccepted(input: AutoApprovalContext): boolean {
  return (
    input.documentType === "proof_of_identity" &&
    /driving[_ ]licence|photocard|dvla-photocard/i.test(`${input.classifiedAs || ""} ${input.template || ""}`)
  );
}

function officialOutstanding(documentType: string): boolean {
  return policyForDocumentType(documentType).officialCheck === "dvla_manual";
}

function collectNormalization(input: AutoApprovalContext): string[] {
  const keys = new Set([
    ...Object.keys(input.ocrFields || {}),
    ...Object.keys(input.declaredFields || {}),
    ...Object.keys(input.confirmedFields || {}),
  ]);
  const changed: string[] = [];
  for (const key of keys) {
    if (key.startsWith("_")) continue;
    const extracted = field(input.ocrFields, key);
    const declared = field(input.declaredFields, key);
    const confirmed = field(input.confirmedFields, key);
    const extractedNorm = comparable(extracted, key);
    if (extracted && declared && extracted !== declared && extractedNorm && extractedNorm === comparable(declared, key)) {
      changed.push(key);
    }
    if (extracted && confirmed && extracted !== confirmed && extractedNorm && extractedNorm === comparable(confirmed, key)) {
      changed.push(key);
    }
  }
  return [...new Set(changed)];
}

function genuineConfirmedContradiction(input: AutoApprovalContext, key: string): boolean {
  const confirmed = field(input.confirmedFields, key);
  const extracted = field(input.ocrFields, key);
  if (!confirmed || !extracted) return false;
  if (key === "address" || key === "keeper_address") {
    return !addressesCompatible(confirmed, extracted);
  }
  return comparable(confirmed, key) !== comparable(extracted, key);
}

export function evaluateAutoApproval(input: AutoApprovalContext): AutoApprovalEvaluation {
  const today = isoDate(input.today || null) || londonToday();
  const policy = policyForDocumentType(input.documentType);
  const pending = (input.status || "").toLowerCase() === "pending";
  const reasons: string[] = [];
  const normalizedFields = collectNormalization(input);
  const officialVerificationOutstanding = officialOutstanding(input.documentType);
  const base = {
    documentId: input.documentId,
    documentType: input.documentType,
    officialVerificationOutstanding,
    normalizedFields,
    pending,
  };

  const finish = (lane: AutoApprovalLane, extra: string[] = []): AutoApprovalEvaluation => ({
    ...base,
    lane,
    autoApprovable: lane === "auto_approve" || lane === "auto_normalize",
    reasons: [...reasons, ...extra],
  });

  if (PHOTO_TYPES.has(input.documentType) || policy.requirement === "photograph") {
    return finish("admin_decision", ["Photographs require a human visual decision."]);
  }

  const template = templateOf(input);
  const categories = new Set(input.exceptions.map((item) => item.category));

  if (policy.requirement === "optional") {
    const licence = field(input.ocrFields, "licence_number") || field(input.ocrFields, "vehicle_registration");
    const known = input.documentType === "electronic_counterpart" ? input.driverLicenceNumber : input.vehiclePlate;
    const key = input.documentType === "electronic_counterpart" ? "licence_number" : "vehicle_registration";
    if (licence && known && comparable(licence, key) !== comparable(known, key)) {
      return finish("admin_decision", ["Optional supporting evidence contradicts a mandatory document."]);
    }
    return finish("optional_or_ocr_limitation", ["Optional supporting document. Absence or a different optional upload does not block activation."]);
  }

  if (input.classificationMismatch && !photocardIdentityAccepted(input) && !policy.acceptedWrongSlotTemplates.includes(template)) {
    return finish("driver_action", ["The uploaded file does not match the document slot."]);
  }

  if (policy.rejectedTemplates.includes(template)) {
    return finish("driver_action", ["The uploaded layout belongs to a different document type."]);
  }

  if (
    categories.has("wrong_document") &&
    !photocardIdentityAccepted(input) &&
    !policy.acceptedWrongSlotTemplates.includes(template)
  ) {
    return finish("driver_action", ["Wrong document uploaded."]);
  }

  if (categories.has("missing_page")) {
    return finish("driver_action", ["A required page is missing."]);
  }

  if (input.documentType === "proof_of_identity" && input.drivingLicenceSatisfiesIdentity) {
    return finish("optional_or_ocr_limitation", ["A UK photocard driving licence already satisfies proof of identity."]);
  }

  const expiryRequired = ["driving_licence", "pco_licence", "phv_licence", "insurance_certificate", "mot_certificate"].includes(
    input.documentType
  );
  const expiry = isoDate(field(input.ocrFields, "expiry_date"));
  if (expiryRequired && !expiry) {
    if (categories.has("unreadable_document") || categories.has("processing_failure")) {
      return finish("driver_action", ["The document is unreadable and the expiry date could not be established."]);
    }
    return finish("admin_decision", ["The expiry date could not be read."]);
  }
  if (expiryRequired && expiry && expiry < today && input.documentType !== "mot_certificate") {
    return finish("driver_action", ["The document is already expired and must be replaced."]);
  }

  const missingCritical = policy.criticalFields.filter((key) => {
    const value = field(input.ocrFields, key);
    return !value || looksUnreadable(value);
  });

  if (
    missingCritical.length &&
    (categories.has("unreadable_document") || categories.has("processing_failure"))
  ) {
    return finish("driver_action", [`Critical fields could not be read: ${missingCritical.join(", ")}.`]);
  }

  if (input.documentType === "driving_licence") {
    const licence = field(input.ocrFields, "licence_number");
    const surname = field(input.ocrFields, "surname");
    const dob = isoDate(field(input.ocrFields, "date_of_birth"));
    if (!licence || !surname || !dob || !expiry) {
      return finish(
        categories.has("unreadable_document") ? "driver_action" : "admin_decision",
        ["Driving licence critical identity fields are incomplete."]
      );
    }
    if (input.profileSurname && !namesCompatible(surname, input.profileSurname)) {
      return finish("admin_decision", ["Driving licence surname does not match the driver record."]);
    }
    if (input.profileDateOfBirth && dob !== isoDate(input.profileDateOfBirth)) {
      return finish("admin_decision", ["Driving licence date of birth does not match the driver record."]);
    }
    if (input.driverLicenceNumber && comparable(licence, "licence_number") !== comparable(input.driverLicenceNumber, "licence_number")) {
      return finish("admin_decision", ["Driving licence number does not match the number already on file."]);
    }
    for (const key of ["licence_number", "surname", "date_of_birth", "expiry_date"]) {
      if (genuineConfirmedContradiction(input, key)) {
        return finish("admin_decision", ["A historical confirmation differs from OCR after normalisation and is not treated as ground truth."]);
      }
    }
    reasons.push("Driving licence fields, identity consistency and expiry passed. Official DVLA verification remains outstanding.");
    return finish(normalizedFields.length ? "auto_normalize" : "auto_approve");
  }

  if (input.documentType === "pco_licence") {
    const licence = field(input.ocrFields, "licence_number");
    const authority = field(input.ocrFields, "issuing_authority");
    if (!licence || !authority || !expiry) {
      return finish("admin_decision", ["PCO licence number, authority or expiry is missing."]);
    }
    if (normalizeLicenceAuthority(authority) === "unclear" || normalizeLicenceAuthority(authority) === "missing") {
      return finish("admin_decision", ["PCO issuing authority could not be normalised."]);
    }
    if (input.vehicleAuthority && authorityMatchStatus(authority, input.vehicleAuthority) === "mismatch") {
      return finish("admin_decision", ["Driver and vehicle licensing authorities do not match after normalisation."]);
    }
    const surname = field(input.ocrFields, "surname") || field(input.ocrFields, "full_name");
    if (input.profileSurname && surname && !namesCompatible(surname, input.profileSurname)) {
      return finish("admin_decision", ["PCO holder name does not match the driver record."]);
    }
    for (const key of ["licence_number", "issuing_authority", "expiry_date"]) {
      if (genuineConfirmedContradiction(input, key)) {
        return finish("admin_decision", ["A historical confirmation differs from OCR after normalisation and is not treated as ground truth."]);
      }
    }
    if (template && !policy.knownTemplates.includes(template) && template !== "unknown") {
      reasons.push("Known critical fields passed on an uncommon layout.");
    }
    if (!template || template === "unknown") {
      if (missingCritical.length) return finish("admin_decision", ["Unknown PCO layout with incomplete critical fields."]);
    }
    reasons.push("PCO licence fields, authority consistency and expiry passed.");
    return finish(normalizedFields.length ? "auto_normalize" : "auto_approve");
  }

  if (input.documentType === "phv_licence") {
    const licence = field(input.ocrFields, "licence_number");
    const authority = field(input.ocrFields, "issuing_authority");
    const plate = field(input.ocrFields, "vehicle_registration");
    if (!licence || !authority || !plate || !expiry) {
      return finish("admin_decision", ["PHV licence number, authority, registration or expiry is missing."]);
    }
    if (!input.vehiclePlate) return finish("admin_decision", ["The current vehicle registration is missing."]);
    if (normalizeRegistration(plate) !== normalizeRegistration(input.vehiclePlate)) {
      return finish("admin_decision", ["PHV registration does not match the current vehicle."]);
    }
    if (normalizeLicenceAuthority(authority) === "unclear") {
      return finish("admin_decision", ["PHV issuing authority could not be normalised."]);
    }
    if (input.driverAuthority && authorityMatchStatus(authority, input.driverAuthority) === "mismatch") {
      return finish("admin_decision", ["Vehicle and driver licensing authorities do not match after normalisation."]);
    }
    for (const key of ["licence_number", "issuing_authority", "vehicle_registration", "expiry_date"]) {
      if (genuineConfirmedContradiction(input, key)) {
        return finish("admin_decision", ["A historical confirmation differs from OCR after normalisation and is not treated as ground truth."]);
      }
    }
    reasons.push("PHV licence fields, registration, authority consistency and expiry passed.");
    return finish(normalizedFields.length ? "auto_normalize" : "auto_approve");
  }

  if (input.documentType === "insurance_certificate") {
    const covered = field(input.ocrFields, "covered_vehicle_registrations");
    if (!expiry) return finish("admin_decision", ["Insurance expiry could not be read."]);
    if (!hireAndRewardEstablished(input.ocrFields) || categories.has("insurance_coverage_unclear")) {
      return finish("admin_decision", ["Hire and Reward cover could not be established from the certificate alone."]);
    }
    if (!input.vehiclePlate || !insuranceCoversPlate(covered, input.vehiclePlate)) {
      return finish("admin_decision", ["Insurance does not clearly cover the current vehicle registration."]);
    }
    for (const key of ["expiry_date", "covered_vehicle_registrations", "hire_and_reward"]) {
      if (genuineConfirmedContradiction(input, key)) {
        return finish("admin_decision", ["A historical confirmation differs from OCR after normalisation and is not treated as ground truth."]);
      }
    }
    reasons.push("Insurance expiry, Hire and Reward and vehicle cover passed.");
    return finish(normalizedFields.length ? "auto_normalize" : "auto_approve");
  }

  if (input.documentType === "mot_certificate") {
    const plate = field(input.ocrFields, "vehicle_registration");
    const testDate = isoDate(field(input.ocrFields, "test_date"));
    const result = field(input.ocrFields, "test_result");
    if (!plate || !testDate || !expiry || !result) {
      return finish("admin_decision", ["MOT registration, test date, result or expiry is missing."]);
    }
    if (!input.vehiclePlate || normalizeRegistration(plate) !== normalizeRegistration(input.vehiclePlate)) {
      return finish("admin_decision", ["MOT registration does not match the current vehicle."]);
    }
    if (!motPassed(result)) {
      return finish("driver_action", ["The MOT result is not a pass."]);
    }
    const motDue = resolveMotOperatorDue({
      driverAuthority: input.driverAuthority,
      vehicleAuthority: input.vehicleAuthority,
      testDate,
      certificateExpiry: expiry,
      firstRegistrationDate: input.firstRegistrationDate,
      licenceGrantDate: input.licenceGrantDate,
      today,
    });
    if (motDue.needsDateCheck || !motDue.complianceDue) {
      return finish("admin_decision", ["The MOT operator due date cannot be calculated yet."]);
    }
    if (motDue.complianceDue < today) {
      return finish("driver_action", ["The MOT is already due under the operator rule."]);
    }
    reasons.push("MOT registration, pass result and operator rule passed.");
    return finish(normalizedFields.length ? "auto_normalize" : "auto_approve");
  }

  if (input.documentType === "v5c_logbook") {
    const plate = field(input.ocrFields, "vehicle_registration");
    const make = field(input.ocrFields, "vehicle_make");
    const model = field(input.ocrFields, "vehicle_model");
    const colour = field(input.ocrFields, "vehicle_colour");
    const firstRegistration = isoDate(field(input.ocrFields, "first_registration_date"));
    if (!plate || !make || !model || !colour || !firstRegistration) {
      return finish("admin_decision", ["V5C registration, make, model, colour or first registration date is missing."]);
    }
    if (!input.vehiclePlate || normalizeRegistration(plate) !== normalizeRegistration(input.vehiclePlate)) {
      return finish("admin_decision", ["V5C registration does not match the current vehicle."]);
    }
    const manufactured = field(input.ocrFields, "year_of_manufacture") || input.declaredVehicleYear;
    if (manufactured && firstRegistration.slice(0, 4) !== String(manufactured).slice(0, 4) && Math.abs(Number(firstRegistration.slice(0, 4)) - Number(String(manufactured).slice(0, 4))) > 1) {
      return finish("admin_decision", ["Declared or manufactured year conflicts with V5C first registration."]);
    }
    reasons.push("V5C identity fields and registration passed. Keeper difference is not treated as failure.");
    return finish(normalizedFields.length ? "auto_normalize" : "auto_approve");
  }

  if (input.documentType === "proof_of_identity") {
    const name = field(input.ocrFields, "full_name") || [field(input.ocrFields, "forenames"), field(input.ocrFields, "surname")].filter(Boolean).join(" ");
    if (!name) {
      return finish("admin_decision", ["Identity holder name could not be read. This is an OCR limitation, not an automatic compliance failure."]);
    }
    if (input.profileSurname && !namesCompatible(name, input.profileSurname)) {
      return finish("admin_decision", ["Identity holder name does not match the driver record."]);
    }
    reasons.push("Identity holder name is readable and consistent.");
    return finish(normalizedFields.length ? "auto_normalize" : "auto_approve");
  }

  if (input.documentType === "proof_of_address") {
    const name = field(input.ocrFields, "full_name");
    const address = field(input.ocrFields, "address");
    const postcode = field(input.ocrFields, "postcode");
    if (!name || !address || !postcode) {
      if (photocardIdentityAccepted({ ...input, documentType: "proof_of_identity" }) || template === "dvla-photocard") {
        return finish("admin_decision", ["A photocard was uploaded for address, but name, address or postcode is incomplete."]);
      }
      return finish("admin_decision", ["OCR limitation: address evidence is incomplete. Visual address check remains required."]);
    }
    if (input.profileSurname && !namesCompatible(name, input.profileSurname)) {
      return finish("admin_decision", ["Address holder name does not match the driver record."]);
    }
    if (input.profilePostcode && comparable(postcode, "postcode") !== comparable(input.profilePostcode, "postcode")) {
      return finish("admin_decision", ["Address postcode does not match the driver record."]);
    }
    if (input.profileAddress && !addressesCompatible(address, input.profileAddress) && comparable(postcode, "postcode") !== comparable(input.profilePostcode, "postcode")) {
      return finish("admin_decision", ["Address does not match the driver record after normalisation."]);
    }
    reasons.push("Address name, address and postcode passed after normalisation.");
    return finish(normalizedFields.length ? "auto_normalize" : "auto_approve");
  }

  if (input.documentType === "bank_statement") {
    if (input.classifiedAs === "hmrc_ni_letter" || /hmrc|national insurance/i.test(String(input.classifiedAs || ""))) {
      return finish("driver_action", ["The uploaded file looks like an HMRC National Insurance letter, not a bank statement."]);
    }
    const holder = field(input.ocrFields, "account_holder");
    const evidenceDate = isoDate(field(input.ocrFields, "evidence_date"));
    if (!holder || !evidenceDate) {
      return finish("admin_decision", ["OCR limitation: bank account holder or evidence date could not be read. Visual ownership check remains required."]);
    }
    const driverName = [input.profileForenames, input.profileSurname].filter(Boolean).join(" ");
    if (driverName && !namesCompatible(holder, input.profileSurname) && !namesCompatible(holder, driverName)) {
      return finish("admin_decision", ["Bank account holder does not match the driver record."]);
    }
    reasons.push("Bank ownership evidence passed. Payment data remains a later operational step.");
    return finish(normalizedFields.length ? "auto_normalize" : "auto_approve");
  }

  if (missingCritical.length) {
    return finish("admin_decision", [`Required fields are incomplete: ${missingCritical.join(", ")}.`]);
  }

  return finish("admin_decision", ["No auto-approval rule exists for this document type."]);
}
