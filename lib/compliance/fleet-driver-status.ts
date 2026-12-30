import { createAdminClient } from "@/lib/supabase/admin";
import { londonToday } from "@/lib/compliance/mot-due";
import { evaluateOperationalCompliance, type OperationalDocument } from "@/lib/compliance/operational-engine";
import { evaluateAutoApproval, type AutoApprovalContext } from "@/lib/document-intelligence/auto-approval-evaluator";
import { looksUnreadable, normalizeDateValue, normaliseComparable } from "@/lib/document-intelligence/normalize";
import { normalizeIdentity } from "@/lib/document-intelligence/auto-review";
import { photoSlotSatisfiedByTypes, REQUIRED_VEHICLE_PHOTO_SLOTS } from "@/lib/document-intelligence/photo-slots";
import type { ShadowException } from "@/lib/document-intelligence/shadow/types";
import type { StructuredFields } from "@/lib/document-intelligence/types";

type Json = Record<string, unknown>;

const LEGAL_DRIVER_DOCS = ["driving_licence", "pco_licence"] as const;
const LEGAL_VEHICLE_DOCS = ["phv_licence", "insurance_certificate", "mot_certificate", "v5c_logbook"] as const;
const PHOTO_TYPES = new Set([
  "profile_photo",
  "vehicle_photo_exterior_front",
  "vehicle_photo_exterior_rear",
  "vehicle_photo_exterior_side",
  "vehicle_photo_interior",
  "vehicle_photo_interior_front",
  "vehicle_photo_interior_rear",
]);

export type DriverFleetStatus = {
  driverId: string;
  driverCode: string | null;
  accountApproved: boolean;
  documentsApproved: boolean;
  mandatoryPresent: boolean;
  currentlyCompliant: boolean;
  identityReviewed: boolean;
  officiallyVerified: boolean;
  activationReady: boolean;
  liveCanReceiveJobs: boolean;
  liveAppVehicleEligible: boolean;
  liveDriverEligibility: boolean;
  canReceiveJobsIfEnforced: boolean;
  autoApprovableEligibleDocs: boolean;
  photosOnly: boolean;
  needsPhotoUpload: boolean;
  needsOfficialVerification: boolean;
  needsAdminIntervention: boolean;
  needsDriverUpload: boolean;
  restrictedLive: boolean;
  restrictedIfEnforced: boolean;
  restrictionReasons: string[];
  liveRestrictionReasons: string[];
  nextAction: string;
  activationDistance: number;
  remainingAdminItems: number;
  remainingDriverItems: number;
  remainingPhotoItems: number;
};

export type FleetStatusSummary = {
  drivers: number;
  mandatoryPresent: number;
  currentlyCompliant: number;
  autoApprovableEligibleDocs: number;
  photosOnly: number;
  needsPhotoUpload: number;
  needsOfficialVerification: number;
  needsAdminIntervention: number;
  needsDriverUpload: number;
  activationReady: number;
  liveCanReceiveJobs: number;
  liveAppVehicleEligible: number;
  liveDriverEligibility: number;
  canReceiveJobsIfEnforced: number;
  restrictedLive: number;
  accountApproved: number;
  documentsApproved: number;
  identityReviewed: number;
  officiallyVerified: number;
};

function text(value: unknown) {
  if (value == null) return null;
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const joined = [record.line1, record.address, record.formatted, record.postcode]
      .map((part) => (part == null ? "" : String(part).trim()))
      .filter(Boolean)
      .join(", ");
    return joined || null;
  }
  const next = String(value).trim();
  return next && next !== "[object Object]" ? next : null;
}

function fieldsOf(row: Json | undefined): StructuredFields {
  const raw = (row?.fields || {}) as Record<string, unknown>;
  const next: StructuredFields = {};
  for (const [key, value] of Object.entries(raw)) next[key] = value == null ? null : String(value);
  return next;
}

function parseExceptions(fields: StructuredFields): ShadowException[] {
  try {
    const parsed = JSON.parse(fields._exceptions || "[]");
    return Array.isArray(parsed) ? (parsed as ShadowException[]) : [];
  } catch {
    return [];
  }
}

function iso(value: string | null | undefined) {
  if (!value) return null;
  return normalizeDateValue(value) || (/^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null);
}

function presentField(fields: StructuredFields, key: string) {
  const value = fields[key];
  return Boolean(value && String(value).trim() && !looksUnreadable(String(value)));
}

async function fetchAll(table: string, columns: string) {
  const supabase = createAdminClient();
  if (!supabase) throw new Error("Supabase is not configured");
  const rows: Json[] = [];
  for (let from = 0; from < 40000; from += 1000) {
    const { data, error } = await supabase.from(table).select(columns).range(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...(((data || []) as unknown) as Json[]));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

function asDoc(row: Json, layers: Map<string, Record<string, Json>>): OperationalDocument {
  const ocr = fieldsOf(layers.get(String(row.id))?.ocr_extracted);
  return {
    documentType: String(row.document_type),
    status: text(row.status),
    expiryDate: text(row.expiry_date) || ocr.expiry_date || null,
    fileUrl: text(row.file_url),
    issuingAuthority: text(row.issuing_authority) || ocr.issuing_authority || null,
    testDate: ocr.test_date || null,
    firstRegistrationDate: ocr.first_registration_date || null,
  };
}

function currentFile(docs: Json[], type: string) {
  return docs.find((doc) => doc.document_type === type && doc.file_url);
}

function approved(doc: Json | undefined) {
  return Boolean(doc?.file_url) && String(doc?.status || "").toLowerCase() === "approved";
}

function contradictions(confirmed: StructuredFields, ocr: StructuredFields) {
  return Object.keys(confirmed).some((key) => {
    if (key.startsWith("_") || !confirmed[key] || !ocr[key]) return false;
    const left = key === "licence_number" ? normalizeIdentity(confirmed[key]) : normaliseComparable(confirmed[key], key);
    const right = key === "licence_number" ? normalizeIdentity(ocr[key]) : normaliseComparable(ocr[key], key);
    return Boolean(left && right && left !== right);
  });
}

export async function loadFleetDriverStatuses(): Promise<DriverFleetStatus[]> {
  const today = londonToday();
  const [
    drivers,
    driverDocs,
    vehicleDocs,
    fieldSets,
    register,
    extended,
    vehicles,
    compliance,
    profiles,
    appVehicles,
    eligibility,
    dvlaChecks,
  ] = await Promise.all([
    fetchAll("drivers", "id, status, is_active, is_approved, first_name, last_name, email, phone, driver_code, profile_photo_status, profile_photo_url, deleted_at"),
    fetchAll("driver_documents", "id, driver_id, document_type, status, file_url, licence_number, issuing_authority, expiry_date"),
    fetchAll("vehicle_documents", "id, vehicle_id, document_type, status, file_url, licence_number, issuing_authority, expiry_date"),
    fetchAll("document_field_sets", "document_id, driver_id, vehicle_id, document_type, layer, fields"),
    fetchAll("compliance_driver_register", "driver_id, date_of_birth, address, postcode"),
    fetchAll("driver_profile_extended", "driver_id, date_of_birth, home_address, deleted_at"),
    fetchAll("vehicles", "id, driver_id, license_plate, year, status, deleted_at"),
    fetchAll("driver_compliance_v3", "driver_id, can_receive_jobs, compliance_status"),
    fetchAll("chauffeur_profiles", "driver_id, current_status"),
    fetchAll("driver_app_vehicle", "driver_id, can_receive_jobs"),
    fetchAll("driver_eligibility", "id, can_receive_jobs"),
    fetchAll("dvla_licence_checks", "driver_id, used_at, verification_result"),
  ]);

  const layers = new Map<string, Record<string, Json>>();
  const officialDrivers = new Set<string>();
  for (const row of fieldSets) {
    if (!row.document_id) continue;
    const id = String(row.document_id);
    if (!layers.has(id)) layers.set(id, {});
    layers.get(id)![String(row.layer)] = row;
    if (row.layer === "officially_verified" && row.driver_id) officialDrivers.add(String(row.driver_id));
  }
  for (const row of dvlaChecks) {
    if (row.used_at && row.driver_id) officialDrivers.add(String(row.driver_id));
  }

  const registerByDriver = new Map(register.map((row) => [String(row.driver_id), row]));
  const extendedByDriver = new Map(extended.filter((row) => !row.deleted_at).map((row) => [String(row.driver_id), row]));
  const complianceByDriver = new Map(compliance.map((row) => [String(row.driver_id), row]));
  const submitted = new Set(
    profiles
      .filter((row) => ["SUBMITTED", "REVIEWED", "ACCEPTED"].includes(String(row.current_status || "").toUpperCase()))
      .map((row) => String(row.driver_id))
  );
  const appEligible = new Set(appVehicles.filter((row) => row.can_receive_jobs === true).map((row) => String(row.driver_id)));
  const eligibilityEligible = new Set(eligibility.filter((row) => row.can_receive_jobs === true).map((row) => String(row.id)));

  const ocrByDriverType = new Map<string, StructuredFields>();
  const ocrByVehicleType = new Map<string, StructuredFields>();
  for (const doc of driverDocs) {
    const ocr = fieldsOf(layers.get(String(doc.id))?.ocr_extracted);
    if (Object.keys(ocr).length) ocrByDriverType.set(`${doc.driver_id}:${doc.document_type}`, ocr);
  }
  for (const doc of vehicleDocs) {
    const ocr = fieldsOf(layers.get(String(doc.id))?.ocr_extracted);
    if (Object.keys(ocr).length) ocrByVehicleType.set(`${doc.vehicle_id}:${doc.document_type}`, ocr);
  }

  const statuses: DriverFleetStatus[] = [];
  for (const driver of drivers.filter((row) => !row.deleted_at)) {
    const driverId = String(driver.id);
    const profile = registerByDriver.get(driverId);
    const extra = extendedByDriver.get(driverId);
    const docsForDriver = driverDocs.filter((row) => String(row.driver_id) === driverId);
    const driverVehicles = vehicles.filter((row) => String(row.driver_id) === driverId && !row.deleted_at);
    const evaluated = evaluateOperationalCompliance({
      driverId,
      accountStatus: text(driver.status),
      firstName: text(driver.first_name),
      lastName: text(driver.last_name),
      email: text(driver.email),
      phone: text(driver.phone),
      dateOfBirth: text(profile?.date_of_birth) || text(extra?.date_of_birth),
      address: text(profile?.address) || text(extra?.home_address),
      postcode: text(profile?.postcode),
      profilePhotoApproved: String(driver.profile_photo_status || "") === "approved",
      assessmentAccepted: submitted.has(driverId),
      documents: docsForDriver.map((row) => asDoc(row, layers)),
      vehicles: driverVehicles.map((vehicle) => ({
        vehicleId: String(vehicle.id),
        year: vehicle.year == null ? null : Number(vehicle.year),
        plate: text(vehicle.license_plate),
        documents: vehicleDocs.filter((row) => String(row.vehicle_id) === String(vehicle.id)).map((row) => asDoc(row, layers)),
      })),
      today,
    });

    const vehicle = driverVehicles[0] || null;
    const vdocs = vehicle ? vehicleDocs.filter((row) => String(row.vehicle_id) === String(vehicle.id)) : [];
    const dl = currentFile(docsForDriver, "driving_licence");
    const identity = currentFile(docsForDriver, "proof_of_identity");
    const identityReviewed = approved(dl) || approved(identity);
    const legalDocs = [
      ...LEGAL_DRIVER_DOCS.map((type) => currentFile(docsForDriver, type)),
      ...LEGAL_VEHICLE_DOCS.map((type) => currentFile(vdocs, type)),
    ];
    const identityPresent = Boolean(dl?.file_url || identity?.file_url);
    const mandatoryPresent = legalDocs.every(Boolean) && identityPresent && driverVehicles.length > 0;
    const documentsApproved = mandatoryPresent && legalDocs.every((doc) => approved(doc)) && identityReviewed;

    const photoTypes = vdocs.filter((doc) => doc.file_url).map((doc) => String(doc.document_type));
    const photosPresent = REQUIRED_VEHICLE_PHOTO_SLOTS.every((slot) => photoSlotSatisfiedByTypes(photoTypes, slot));
    const photosApproved =
      photosPresent &&
      REQUIRED_VEHICLE_PHOTO_SLOTS.every((slot) =>
        vdocs.some(
          (doc) =>
            photoSlotSatisfiedByTypes([String(doc.document_type)], slot) &&
            doc.file_url &&
            String(doc.status || "").toLowerCase() === "approved"
        )
      );
    const profilePhotoPending = String(driver.profile_photo_status || "") === "pending" && Boolean(driver.profile_photo_url);
    const pendingPhotos = [
      ...vdocs.filter((doc) => PHOTO_TYPES.has(String(doc.document_type)) && doc.file_url && String(doc.status) === "pending"),
    ];
    if (profilePhotoPending) pendingPhotos.push({ document_type: "profile_photo" });

    const pendingMandatory = [
      ...docsForDriver.filter(
        (doc) =>
          doc.file_url &&
          String(doc.status) === "pending" &&
          ([...LEGAL_DRIVER_DOCS, "proof_of_identity", "proof_of_address", "bank_statement"] as string[]).includes(String(doc.document_type))
      ),
      ...vdocs.filter(
        (doc) =>
          doc.file_url &&
          String(doc.status) === "pending" &&
          (LEGAL_VEHICLE_DOCS as readonly string[]).includes(String(doc.document_type))
      ),
    ];

    const dlDoc = dl;
    const dlOcr = driverId ? ocrByDriverType.get(`${driverId}:driving_licence`) : undefined;
    const dlReady = Boolean(
      dlOcr &&
        (dlOcr.licence_number || dlDoc?.licence_number) &&
        presentField(dlOcr, "surname") &&
        iso(dlOcr.date_of_birth || null) &&
        iso(dlOcr.expiry_date || null) &&
        String(iso(dlOcr.expiry_date || null) || "") >= today
    );

    let autoApprovableEligibleDocs = pendingMandatory.length > 0;
    let needsAdminIntervention = false;
    const legalUploadReasons = evaluated.reasons.filter(
      (reason) =>
        (reason.scope === "driver" || reason.scope === "vehicle") &&
        (reason.code.endsWith("_missing") ||
          reason.code.endsWith("_expired") ||
          reason.code === "mot_overdue" ||
          reason.code === "no_vehicle")
    );
    let needsDriverUpload = legalUploadReasons.length > 0;
    const missingPhotoSlots = REQUIRED_VEHICLE_PHOTO_SLOTS.filter((slot) => !photoSlotSatisfiedByTypes(photoTypes, slot));
    let historical = false;
    for (const doc of pendingMandatory) {
      const documentId = String(doc.id);
      const ocr = fieldsOf(layers.get(documentId)?.ocr_extracted);
      const declared = fieldsOf(layers.get(documentId)?.declared);
      const confirmed = fieldsOf(layers.get(documentId)?.admin_confirmed);
      const pco = ocrByDriverType.get(`${driverId}:pco_licence`);
      const phv = vehicle ? ocrByVehicleType.get(`${vehicle.id}:phv_licence`) : undefined;
      const v5c = vehicle ? ocrByVehicleType.get(`${vehicle.id}:v5c_logbook`) : undefined;
      const context: AutoApprovalContext = {
        documentId,
        documentType: String(doc.document_type),
        status: text(doc.status),
        template: ocr._classification_template || null,
        classifiedAs: ocr._classified_as || null,
        classificationMismatch: ocr._classification_mismatch === "true",
        ocrFields: ocr,
        declaredFields: declared,
        confirmedFields: confirmed,
        exceptions: parseExceptions(ocr),
        profileSurname: text(driver.last_name),
        profileForenames: text(driver.first_name),
        profileDateOfBirth: text(profile?.date_of_birth),
        profileAddress: text(profile?.address),
        profilePostcode: text(profile?.postcode),
        driverLicenceNumber: text(dlDoc?.licence_number) || text(dlOcr?.licence_number),
        driverAuthority: text(pco?.issuing_authority) || text(docsForDriver.find((row) => row.document_type === "pco_licence")?.issuing_authority),
        vehicleAuthority: text(phv?.issuing_authority),
        vehiclePlate: text(vehicle?.license_plate),
        firstRegistrationDate: text(v5c?.first_registration_date),
        declaredVehicleYear: text(vehicle?.year),
        drivingLicenceSatisfiesIdentity: dlReady,
        today,
      };
      const decision = evaluateAutoApproval(context);
      if (!decision.autoApprovable) autoApprovableEligibleDocs = false;
      if (decision.lane === "admin_decision") needsAdminIntervention = true;
      if (decision.lane === "driver_action") needsDriverUpload = true;
      if (contradictions(confirmed, ocr)) historical = true;
    }
    if (pendingMandatory.length === 0) autoApprovableEligibleDocs = documentsApproved;
    if (historical) needsAdminIntervention = true;
    if (evaluated.reasons.some((reason) => reason.code === "authority_needs_check" || reason.code === "mot_needs_date_check" || reason.code === "authority_mismatch")) {
      needsAdminIntervention = true;
    }
    if (docsForDriver.some((doc) => String(doc.status) === "rejected") || vdocs.some((doc) => String(doc.status) === "rejected")) {
      needsDriverUpload = true;
    }

    const photosOnly =
      evaluated.currentlyCompliant &&
      pendingPhotos.length > 0 &&
      pendingMandatory.length === 0 &&
      !needsDriverUpload &&
      photosPresent &&
      missingPhotoSlots.length === 0;
    const needsOfficialVerification = Boolean(dl?.file_url) && !officialDrivers.has(driverId);
    const live = complianceByDriver.get(driverId);
    const liveCanReceiveJobs = live?.can_receive_jobs === true;
    const accountApproved = driver.is_approved === true && String(driver.status) === "approved" && driver.is_active === true;
    const restrictionReasons: string[] = [];
    if (!accountApproved) {
      restrictionReasons.push("Driver account is not approved and active.");
    }
    for (const reason of evaluated.reasons) {
      if (reason.legal || reason.scope === "driver" || reason.scope === "vehicle") {
        restrictionReasons.push(reason.message);
      }
    }
    if (needsOfficialVerification) {
      restrictionReasons.push("Official driving licence verification is outstanding.");
    }
    if (missingPhotoSlots.length) {
      restrictionReasons.push(`Missing photographs: ${missingPhotoSlots.join(", ")}.`);
    }
    for (const reason of evaluated.reasons) {
      if (reason.scope === "activation") restrictionReasons.push(reason.message);
    }

    const remainingPhotoItems = pendingPhotos.length + missingPhotoSlots.length;
    const remainingDriverItems = legalUploadReasons.length;
    const remainingAdminItems =
      pendingMandatory.filter((doc) => String(doc.status) === "pending").length +
      (needsAdminIntervention ? 1 : 0) +
      (needsOfficialVerification ? 1 : 0);

    let nextAction = "No administrator action";
    let activationDistance = 90;
    if (evaluated.eligibleForActivation && accountApproved) {
      nextAction = "Ready to activate";
      activationDistance = 0;
    } else if (photosOnly && accountApproved) {
      nextAction = "Approve photographs";
      activationDistance = 10 + remainingPhotoItems;
    } else if (evaluated.currentlyCompliant && accountApproved && needsOfficialVerification && pendingMandatory.length === 0 && !needsAdminIntervention) {
      nextAction = "Complete official verification";
      activationDistance = 20;
    } else if (evaluated.currentlyCompliant && accountApproved && missingPhotoSlots.length > 0) {
      nextAction = "Driver must upload missing photographs";
      activationDistance = 25 + missingPhotoSlots.length;
    } else if (autoApprovableEligibleDocs && pendingMandatory.length > 0 && accountApproved) {
      nextAction = "Auto-review remaining eligible documents";
      activationDistance = 30 + pendingMandatory.length;
    } else if (needsAdminIntervention || (!accountApproved && evaluated.currentlyCompliant)) {
      nextAction = !accountApproved && evaluated.currentlyCompliant ? "Approve driver account" : "Administrator review";
      activationDistance = 40 + remainingAdminItems;
    } else if (needsDriverUpload) {
      nextAction = "Driver must upload or renew documents";
      activationDistance = 60 + remainingDriverItems;
    } else if (!evaluated.currentlyCompliant) {
      nextAction = "Resolve legal compliance blockers";
      activationDistance = 70;
    } else {
      nextAction = "Complete internal activation requirements";
      activationDistance = 50 + remainingPhotoItems;
    }

    const liveRestrictionReasons: string[] = [];
    if (!liveCanReceiveJobs) {
      if (live?.compliance_status === "missing") liveRestrictionReasons.push("Live compliance view reports missing required documents.");
      else if (live?.compliance_status === "expired") liveRestrictionReasons.push("Live compliance view reports expired documents.");
      else if (live?.compliance_status === "no_vehicle") liveRestrictionReasons.push("Live compliance view reports no vehicle.");
      else liveRestrictionReasons.push("Live Drivers List / compliance view does not allow jobs.");
    }

    statuses.push({
      driverId,
      driverCode: text(driver.driver_code),
      accountApproved,
      documentsApproved,
      mandatoryPresent,
      currentlyCompliant: evaluated.currentlyCompliant,
      identityReviewed,
      officiallyVerified: officialDrivers.has(driverId),
      activationReady: evaluated.eligibleForActivation,
      liveCanReceiveJobs,
      liveAppVehicleEligible: appEligible.has(driverId),
      liveDriverEligibility: eligibilityEligible.has(driverId),
      canReceiveJobsIfEnforced: evaluated.currentlyCompliant && accountApproved,
      autoApprovableEligibleDocs,
      photosOnly,
      needsPhotoUpload: missingPhotoSlots.length > 0,
      needsOfficialVerification,
      needsAdminIntervention,
      needsDriverUpload,
      restrictedLive: !liveCanReceiveJobs,
      restrictedIfEnforced: !evaluated.jobEligibleIfEnforced,
      restrictionReasons: [...new Set(restrictionReasons)],
      liveRestrictionReasons,
      nextAction,
      activationDistance,
      remainingAdminItems,
      remainingDriverItems,
      remainingPhotoItems,
    });
  }

  return statuses.sort((left, right) => left.activationDistance - right.activationDistance || String(left.driverCode).localeCompare(String(right.driverCode)));
}

export function summarizeFleet(statuses: DriverFleetStatus[]): FleetStatusSummary {
  const count = (predicate: (row: DriverFleetStatus) => boolean) => statuses.filter(predicate).length;
  return {
    drivers: statuses.length,
    mandatoryPresent: count((row) => row.mandatoryPresent),
    currentlyCompliant: count((row) => row.currentlyCompliant),
    autoApprovableEligibleDocs: count((row) => row.autoApprovableEligibleDocs),
    photosOnly: count((row) => row.photosOnly),
    needsPhotoUpload: count((row) => row.needsPhotoUpload),
    needsOfficialVerification: count((row) => row.needsOfficialVerification),
    needsAdminIntervention: count((row) => row.needsAdminIntervention),
    needsDriverUpload: count((row) => row.needsDriverUpload),
    activationReady: count((row) => row.activationReady),
    liveCanReceiveJobs: count((row) => row.liveCanReceiveJobs),
    liveAppVehicleEligible: count((row) => row.liveAppVehicleEligible),
    liveDriverEligibility: count((row) => row.liveDriverEligibility),
    canReceiveJobsIfEnforced: count((row) => row.canReceiveJobsIfEnforced),
    restrictedLive: count((row) => row.restrictedLive),
    accountApproved: count((row) => row.accountApproved),
    documentsApproved: count((row) => row.documentsApproved),
    identityReviewed: count((row) => row.identityReviewed),
    officiallyVerified: count((row) => row.officiallyVerified),
  };
}

export async function loadDriverFleetStatus(driverId: string) {
  const statuses = await loadFleetDriverStatuses();
  return statuses.find((row) => row.driverId === driverId) || null;
}
