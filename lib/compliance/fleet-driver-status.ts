import { createAdminClient } from "@/lib/supabase/admin";
import { londonToday } from "@/lib/compliance/mot-due";
import { isAcceptedVehicleYear } from "@/lib/vehicles/year-policy";
import { vehicleMatchesCommercialCatalogue } from "@/lib/vehicles/catalog";
import { hasValidProfilePhotoFile } from "@/lib/eligibility/compliance-layers";
import { evaluateOperationalCompliance, type OperationalDocument } from "@/lib/compliance/operational-engine";
import { evaluateAutoApproval, type AutoApprovalContext } from "@/lib/document-intelligence/auto-approval-evaluator";
import { looksUnreadable, normalizeDateValue, normaliseComparable } from "@/lib/document-intelligence/normalize";
import { normalizeIdentity } from "@/lib/document-intelligence/auto-review";
import {
  classificationContradictsDocument,
  classificationNeedsReview,
  resolveDocumentAuthority,
  resolveOperationalDate,
  resolveOperationalField,
} from "@/lib/compliance/evidence-resolution";
import { photoSlotSatisfiedByTypes, REQUIRED_VEHICLE_PHOTO_SLOTS } from "@/lib/document-intelligence/photo-slots";
import { getDriverAccountStatus } from "@/lib/features/drivers/account-status";
import {
  decideUnifiedEligibility,
  type AccountStatusLabel,
  type ComplianceStatusLabel,
  type JobEligibilityLabel,
} from "@/lib/eligibility/unified-decision";
import {
  classifyDriverLifecycle,
  isDailyAdminDecision,
  needsAttentionReasons,
  operationalBlockerCount,
  attentionActionOwner,
  type AttentionActionOwner,
  type DriverLifecycleCategory,
} from "@/lib/eligibility/driver-lifecycle";
import {
  commercialStandardsReady,
  decideLegalComplianceStatus,
  isInvalidLegalFailure,
  isLegalReviewReason,
} from "@/lib/eligibility/compliance-layers";
import {
  compareWorkQueueRows,
  officialVerificationOnlyReady,
  pickPrimaryProblemDocument,
  prioritizeRestrictionPairs,
  prioritizeRestrictionReasons,
} from "@/lib/compliance/work-queue";
import { classifyBlocker } from "@/lib/eligibility/blocker-catalog";
import { buildDocumentSummary } from "@/lib/features/drivers/fleet-table";
import type { ShadowException } from "@/lib/document-intelligence/shadow/types";
import type { StructuredFields } from "@/lib/document-intelligence/types";
import { VEHICLE_MODEL_LABELS } from "@/lib/vehicles/catalog";
import { compactFieldSetRow, compactFieldsFromUnknown, FLEET_FIELD_SET_SELECT } from "@/lib/compliance/fleet-field-sets";
import { readableLicenceAuthority } from "@/lib/document-intelligence/authority";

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
  fullName: string | null;
  phone: string | null;
  email: string | null;
  profilePhotoUrl: string | null;
  vehicleMake: string | null;
  vehicleModel: string | null;
  vehicleMakeModel: string | null;
  vehicleYear: number | null;
  vehicleId: string | null;
  vehicleRegistration: string | null;
  remainingActions: number;
  documentsMandatoryValid: number;
  documentsMandatoryApplicable: number;
  documentsPhotoValid: number;
  documentsPhotoRequired: number;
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
  photosApproved: boolean;
  needsPhotoUpload: boolean;
  needsOfficialVerification: boolean;
  needsAdminIntervention: boolean;
  needsDriverUpload: boolean;
  restrictedLive: boolean;
  restrictedIfEnforced: boolean;
  restrictionReasons: string[];
  restrictionReasonCodes?: string[];
  liveRestrictionReasons: string[];
  nextAction: string;
  activationDistance: number;
  remainingAdminItems: number;
  remainingDriverItems: number;
  remainingPhotoItems: number;
  remainingOfficialItems: number;
  pendingReview: boolean;
  primaryProblemDocumentId: string | null;
  primaryProblemDocumentType: string | null;
  historicalApprovalConflict: boolean;
  vehicleColour: string | null;
  vehicleCategory: string | null;
  accountStatus: AccountStatusLabel;
  complianceStatus: ComplianceStatusLabel;
  jobEligibility: JobEligibilityLabel;
  assessmentAccepted: boolean;
  driverAuthority: string | null;
  vehicleAuthority: string | null;
  workQueueBucket: WorkQueueBucket;
  actionCategory:
    | "Administrator decision required"
    | "Driver upload required"
    | "Official verification required"
    | "Technical/OCR issue"
    | "Informational only"
    | "No action required";
  eligibilitySource: "admin_fleet_eligibility_v1" | "admin-typescript";
  lifecycleCategory: DriverLifecycleCategory;
  remainingOperationalBlockers: number;
  nonBlockingProblemCount: number;
  needsAttention: boolean;
  needsAttentionReasons: string[];
  defaultDailyQueue: boolean;
  internalRemediationOpen: boolean;
  photographsReady: boolean;
  commercialStandardsReady: boolean;
  remainingAdministrativeActions: number;
  attentionActionOwner: AttentionActionOwner;
};

export type WorkQueueBucket =
  | "Admin Review Required"
  | "Driver Action Required"
  | "Official Verification Required"
  | "System Issues"
  | "No Action Required";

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
  jobReady: number;
  jobRestricted: number;
  jobNotEligible: number;
  compliant: number;
  needsReview: number;
  nonCompliant: number;
  adminReviewExclusive: number;
  driverActionExclusive: number;
  officialVerificationExclusive: number;
  remainingAdminItems: number;
  remainingDriverItems: number;
  remainingPhotoItems: number;
  remainingOfficialItems: number;
  systemIssues: number;
  administratorDecisionRequired: number;
  driverUploadRequired: number;
  officialVerificationRequired: number;
  technicalOcrIssue: number;
  informationalOnly: number;
  noActionRequired: number;
  activeReady: number;
  activeNotReady: number;
  pendingApproval: number;
  incompleteApplication: number;
  inactive: number;
  suspended: number;
  dailyAdminDecisions: number;
  needsAttention: number;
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
  return compactFieldsFromUnknown(row?.fields);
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

async function fetchAll(table: string, columns: string, filter?: { column: string; value: string }) {
  const supabase = createAdminClient();
  if (!supabase) throw new Error("Supabase is not configured");
  const rows: Json[] = [];
  for (let from = 0; from < 40000; from += 1000) {
    let query = supabase.from(table).select(columns).range(from, from + 999);
    if (filter) query = query.eq(filter.column, filter.value);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    rows.push(...(((data || []) as unknown) as Json[]));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

async function fetchVehicleDocuments(vehicleIds?: string[]) {
  const columns = "id, vehicle_id, document_type, status, file_url, licence_number, issuing_authority, expiry_date";
  if (!vehicleIds) return fetchAll("vehicle_documents", columns);
  if (!vehicleIds.length) return [];
  const supabase = createAdminClient();
  if (!supabase) throw new Error("Supabase is not configured");
  const rows: Json[] = [];
  for (let from = 0; from < 40000; from += 1000) {
    const { data, error } = await supabase.from("vehicle_documents").select(columns).in("vehicle_id", vehicleIds).range(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...(((data || []) as unknown) as Json[]));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

async function fetchCompactFieldSets(scope?: { driverId?: string; vehicleIds?: string[] }) {
  const supabase = createAdminClient();
  if (!supabase) throw new Error("Supabase is not configured");
  const rows: Json[] = [];
  for (let from = 0; from < 40000; from += 1000) {
    let query = supabase.from("document_field_sets").select(FLEET_FIELD_SET_SELECT).range(from, from + 999);
    if (scope?.driverId && scope.vehicleIds?.length) {
      query = query.or(`driver_id.eq.${scope.driverId},vehicle_id.in.(${scope.vehicleIds.join(",")})`);
    } else if (scope?.driverId) {
      query = query.eq("driver_id", scope.driverId);
    }
    const { data, error } = await query;
    if (error) {
      let fallback = supabase.from("document_field_sets").select("document_id, driver_id, vehicle_id, document_type, layer, fields").range(from, from + 999);
      if (scope?.driverId && scope.vehicleIds?.length) {
        fallback = fallback.or(`driver_id.eq.${scope.driverId},vehicle_id.in.(${scope.vehicleIds.join(",")})`);
      } else if (scope?.driverId) {
        fallback = fallback.eq("driver_id", scope.driverId);
      }
      const fallbackResult = await fallback;
      if (fallbackResult.error) throw new Error(error.message);
      rows.push(
        ...(((fallbackResult.data || []) as unknown) as Json[]).map((row) => ({
          ...row,
          fields: compactFieldsFromUnknown(row.fields),
        }))
      );
      if (!fallbackResult.data || fallbackResult.data.length < 1000) break;
      continue;
    }
    rows.push(...(((data || []) as unknown) as Json[]).map(compactFieldSetRow));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

function displayAuthority(value: string | null | undefined) {
  return readableLicenceAuthority(value);
}

function looksLikeOcrFragment(value: string | null | undefined) {
  const text = String(value || "").trim();
  if (!text) return false;
  if (/\b(sure the|sure that|please note|the following)\b/i.test(text)) return true;
  return text.split(/\s+/).length >= 4 && !VEHICLE_MODEL_LABELS[text];
}

function catalogueVehicleLabel(vehicle: Json | null) {
  if (!vehicle) return { make: null as string | null, model: null as string | null, makeModel: null as string | null };
  const catalog = vehicle.model_id ? VEHICLE_MODEL_LABELS[String(vehicle.model_id)] || null : null;
  if (catalog) {
    return { make: catalog.split(" ")[0] || null, model: catalog, makeModel: catalog };
  }
  const rawMake = text(vehicle.make);
  const rawModel = text(vehicle.model);
  const make = looksLikeOcrFragment(rawMake) ? null : rawMake;
  const model = looksLikeOcrFragment(rawModel) ? null : rawModel;
  const makeModel = [make, model].filter(Boolean).join(" ") || null;
  return { make, model, makeModel };
}

function asDoc(row: Json, layers: Map<string, Record<string, Json>>): OperationalDocument {
  const layer = layers.get(String(row.id)) || {};
  const ocr = fieldsOf(layer.ocr_extracted);
  const declared = fieldsOf(layer.declared);
  const confirmed = fieldsOf(layer.admin_confirmed);
  const official = fieldsOf(layer.officially_verified);
  const authority = resolveDocumentAuthority({
    official: official.issuing_authority,
    confirmed: confirmed.issuing_authority,
    declared: declared.issuing_authority,
    table: text(row.issuing_authority),
  });
  return {
    documentType: String(row.document_type),
    status: text(row.status),
    expiryDate: resolveOperationalDate({
      official: official.expiry_date,
      confirmed: confirmed.expiry_date,
      declared: declared.expiry_date,
      table: text(row.expiry_date),
      ocr: ocr.expiry_date,
    }),
    fileUrl: text(row.file_url),
    issuingAuthority: authority.value,
    authorityConflict: authority.conflict,
    testDate: resolveOperationalDate({
      official: official.test_date || official.mot_test_date,
      confirmed: confirmed.test_date || confirmed.mot_test_date,
      declared: declared.test_date || declared.mot_test_date,
      ocr: ocr.test_date || ocr.mot_test_date,
    }),
    testResult:
      resolveOperationalField({
        official: official.test_result,
        confirmed: confirmed.test_result,
        declared: declared.test_result,
      }).value,
    hireAndReward:
      resolveOperationalField({
        official: official.hire_and_reward || official.permitted_use,
        confirmed: confirmed.hire_and_reward || confirmed.permitted_use,
        declared: declared.hire_and_reward || declared.permitted_use,
      }).value,
    firstRegistrationDate: resolveOperationalDate({
      official: official.first_registration_date,
      confirmed: confirmed.first_registration_date,
      declared: declared.first_registration_date,
      ocr: ocr.first_registration_date,
    }),
    licenceGrantDate: resolveOperationalDate({
      official: official.grant_date,
      confirmed: confirmed.grant_date,
      declared: declared.grant_date,
      ocr: ocr.grant_date,
    }),
    classifiedAs: ocr._classified_as || null,
    classificationMismatch: String(ocr._classification_mismatch || "") === "true",
    extractionStatus: ocr._extraction_status || null,
  };
}

function currentFile(docs: Json[], type: string) {
  return docs.find((doc) => doc.document_type === type && doc.file_url);
}

function approved(doc: Json | undefined) {
  return Boolean(doc?.file_url) && String(doc?.status || "").toLowerCase() === "approved";
}

function identityDocumentReviewed(
  dl: Json | undefined,
  identity: Json | undefined,
  layers: Map<string, Record<string, Json>>
) {
  if (approved(dl)) {
    const ocr = fieldsOf(layers.get(String(dl?.id))?.ocr_extracted);
    const number = normalizeIdentity(text(dl?.licence_number) || ocr.licence_number);
    return Boolean(number && (ocr.surname || ocr.date_of_birth || ocr.expiry_date));
  }
  if (approved(identity)) {
    const ocr = fieldsOf(layers.get(String(identity?.id))?.ocr_extracted);
    return Boolean(ocr.surname || ocr.document_number || ocr.licence_number || ocr.date_of_birth);
  }
  return false;
}

function contradictions(confirmed: StructuredFields, ocr: StructuredFields) {
  return Object.keys(confirmed).some((key) => {
    if (key.startsWith("_") || !confirmed[key] || !ocr[key]) return false;
    const left = key === "licence_number" ? normalizeIdentity(confirmed[key]) : normaliseComparable(confirmed[key], key);
    const right = key === "licence_number" ? normalizeIdentity(ocr[key]) : normaliseComparable(ocr[key], key);
    return Boolean(left && right && left !== right);
  });
}

let fleetStatusCache: { at: number; orgKey: string; rows: DriverFleetStatus[] } | null = null;
let fleetStatusInflight: Promise<DriverFleetStatus[]> | null = null;
const FLEET_STATUS_CACHE_MS = 60_000;
const FLEET_STATUS_STALE_MS = 5 * 60_000;

function fleetCacheKey() {
  return String(process.env.ADMIN_ORGANIZATION_ID || "admin");
}

export function invalidateFleetDriverStatusCache() {
  if (fleetStatusCache) fleetStatusCache.at = 0;
}

export function invalidateDriverFleetStatus(driverId: string) {
  if (!fleetStatusCache) return;
  fleetStatusCache = {
    ...fleetStatusCache,
    at: 0,
    rows: fleetStatusCache.rows.filter((row) => row.driverId !== driverId),
  };
}

function patchFleetCacheRow(row: DriverFleetStatus) {
  if (!fleetStatusCache) return;
  const index = fleetStatusCache.rows.findIndex((item) => item.driverId === row.driverId);
  if (index >= 0) fleetStatusCache.rows[index] = row;
  else fleetStatusCache.rows.push(row);
}

function isInvalidComplianceFailure(reasons: Array<{ code: string; scope: string; legal: boolean }>) {
  return isInvalidLegalFailure(reasons);
}

function workQueueBucketFor(input: {
  nextAction: string;
  needsAdminIntervention: boolean;
  needsDriverUpload: boolean;
  needsPhotoUpload: boolean;
  needsOfficialVerification: boolean;
  pendingReview: boolean;
  systemIssue: boolean;
  jobEligibility?: string;
  currentlyCompliant?: boolean;
  remainingAdminItems?: number;
  remainingDriverItems?: number;
  remainingPhotoItems?: number;
}): WorkQueueBucket {
  if (input.systemIssue) return "System Issues";
  if (
    officialVerificationOnlyReady({
      jobEligibility: input.jobEligibility,
      currentlyCompliant: input.currentlyCompliant,
      needsOfficialVerification: input.needsOfficialVerification,
      needsAdminIntervention: input.needsAdminIntervention,
      needsDriverUpload: input.needsDriverUpload,
      needsPhotoUpload: input.needsPhotoUpload,
      remainingAdminItems: input.remainingAdminItems,
      remainingDriverItems: input.remainingDriverItems,
      remainingPhotoItems: input.remainingPhotoItems,
    })
  ) {
    return "Official Verification Required";
  }
  if (input.needsAdminIntervention || input.pendingReview || input.nextAction === "Administrator review") {
    return "Admin Review Required";
  }
  if (input.needsDriverUpload || input.needsPhotoUpload || input.nextAction.startsWith("Driver must")) {
    return "Driver Action Required";
  }
  if (input.needsOfficialVerification || input.nextAction === "Complete official verification") {
    return "Official Verification Required";
  }
  if (input.nextAction === "No administrator action" || input.nextAction === "Ready to activate") {
    return "No Action Required";
  }
  if (input.nextAction === "Complete internal activation requirements") return "No Action Required";
  return "No Action Required";
}

function actionCategoryFor(input: {
  workQueueBucket: WorkQueueBucket;
  pendingReview: boolean;
  needsAdminIntervention: boolean;
  needsDriverUpload: boolean;
  needsPhotoUpload: boolean;
  needsOfficialVerification: boolean;
  systemIssue: boolean;
  nextAction: string;
}): DriverFleetStatus["actionCategory"] {
  if (input.systemIssue) return "Technical/OCR issue";
  if (input.needsAdminIntervention || input.pendingReview || input.workQueueBucket === "Admin Review Required") {
    return "Administrator decision required";
  }
  if (input.needsDriverUpload || input.needsPhotoUpload || input.workQueueBucket === "Driver Action Required") {
    return "Driver upload required";
  }
  if (input.needsOfficialVerification || input.workQueueBucket === "Official Verification Required") {
    return "Official verification required";
  }
  if (input.nextAction === "Complete internal activation requirements") return "Informational only";
  return "No action required";
}

type SqlFleetRow = {
  driver_id: string;
  account_status: DriverFleetStatus["accountStatus"];
  compliance_status: DriverFleetStatus["complianceStatus"];
  job_eligibility: DriverFleetStatus["jobEligibility"];
  currently_compliant: boolean;
  restriction_reasons?: unknown;
};

function sqlRestrictionMessages(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === "string") return item.trim();
      if (item && typeof item === "object" && "message" in item) {
        return String((item as { message?: unknown }).message || "").trim();
      }
      return "";
    })
    .filter(Boolean);
}

function sqlRestrictionCodes(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (item && typeof item === "object" && "code" in item) {
        return String((item as { code?: unknown }).code || "").trim();
      }
      return "";
    })
    .filter(Boolean);
}

async function loadSqlFleetEligibility(): Promise<Map<string, SqlFleetRow> | null> {
  const supabase = createAdminClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("admin_fleet_eligibility_v1");
  if (error || !Array.isArray(data) || data.length === 0) return null;
  return new Map(
    data.map((row: SqlFleetRow) => [String(row.driver_id), row])
  );
}

async function loadSqlDriverEligibility(driverId: string): Promise<SqlFleetRow | null> {
  const supabase = createAdminClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("driver_job_eligibility", {
    p_driver_id: driverId,
    p_vehicle_id: null,
    p_leg_id: null,
  });
  if (error || !data || typeof data !== "object") return null;
  const payload = data as Record<string, unknown>;
  return {
    driver_id: driverId,
    account_status: (payload.account_status as SqlFleetRow["account_status"]) || "Approved / Active",
    compliance_status: (payload.compliance_status as SqlFleetRow["compliance_status"]) || "Needs Review",
    job_eligibility: (payload.job_eligibility as SqlFleetRow["job_eligibility"]) || "Restricted",
    currently_compliant: payload.currently_compliant === true,
    restriction_reasons: payload.restriction_reasons || payload.reasons,
  };
}

export async function loadFleetDriverStatuses(options?: { allowStale?: boolean }): Promise<DriverFleetStatus[]> {
  const orgKey = fleetCacheKey();
  const age = fleetStatusCache && fleetStatusCache.orgKey === orgKey ? Date.now() - fleetStatusCache.at : Number.POSITIVE_INFINITY;
  if (fleetStatusCache && fleetStatusCache.orgKey === orgKey && age < FLEET_STATUS_CACHE_MS) {
    return fleetStatusCache.rows;
  }
  if (
    options?.allowStale &&
    fleetStatusCache &&
    fleetStatusCache.orgKey === orgKey &&
    age < FLEET_STATUS_STALE_MS
  ) {
    if (!fleetStatusInflight) {
      fleetStatusInflight = computeFleetDriverStatuses()
        .then((rows) => {
          fleetStatusCache = { at: Date.now(), orgKey, rows };
          return rows;
        })
        .finally(() => {
          fleetStatusInflight = null;
        });
    }
    return fleetStatusCache.rows;
  }
  if (fleetStatusInflight) return fleetStatusInflight;
  fleetStatusInflight = computeFleetDriverStatuses()
    .then((rows) => {
      fleetStatusCache = { at: Date.now(), orgKey, rows };
      return rows;
    })
    .finally(() => {
      fleetStatusInflight = null;
    });
  return fleetStatusInflight;
}

async function computeFleetDriverStatuses(scopeDriverId?: string): Promise<DriverFleetStatus[]> {
  const today = londonToday();
  const driverFilter = scopeDriverId ? { column: "id", value: scopeDriverId } : undefined;
  const driverIdFilter = scopeDriverId ? { column: "driver_id", value: scopeDriverId } : undefined;
  const scopedVehicles = scopeDriverId
    ? await fetchAll("vehicles", "id, driver_id, license_plate, make, model, model_id, year, status, deleted_at, updated_at, first_registration_date, color_id, category_id, allowed_categories", driverIdFilter)
    : null;
  const scopedVehicleIdList = scopedVehicles?.map((row) => String(row.id));
  const [
    drivers,
    driverDocs,
    vehicleDocs,
    fieldSets,
    register,
    extended,
    vehicles,
    vehicleColors,
    vehicleCategories,
    compliance,
    profiles,
    appVehicles,
    eligibility,
    dvlaChecks,
    motRegister,
  ] = await Promise.all([
    fetchAll("drivers", "id, status, is_active, is_approved, first_name, last_name, email, phone, driver_code, profile_photo_status, profile_photo_url, deleted_at", driverFilter),
    fetchAll("driver_documents", "id, driver_id, document_type, status, file_url, licence_number, issuing_authority, expiry_date", driverIdFilter),
    fetchVehicleDocuments(scopedVehicleIdList),
    fetchCompactFieldSets(scopeDriverId ? { driverId: scopeDriverId, vehicleIds: scopedVehicleIdList } : undefined),
    fetchAll("compliance_driver_register", "driver_id, date_of_birth, address, postcode", driverIdFilter),
    fetchAll("driver_profile_extended", "driver_id, date_of_birth, home_address, deleted_at", driverIdFilter),
    scopedVehicles
      ? Promise.resolve(scopedVehicles)
      : fetchAll("vehicles", "id, driver_id, license_plate, make, model, model_id, year, status, deleted_at, updated_at, first_registration_date, color_id, category_id, allowed_categories"),
    fetchAll("vehicle_colors", "id, name"),
    fetchAll("vehicle_categories", "id, name"),
    fetchAll("driver_compliance_v3", "driver_id, can_receive_jobs, compliance_status", driverIdFilter),
    fetchAll("chauffeur_profiles", "driver_id, current_status", driverIdFilter),
    fetchAll("driver_app_vehicle", "driver_id, can_receive_jobs", driverIdFilter),
    fetchAll("driver_eligibility", "id, can_receive_jobs", scopeDriverId ? { column: "id", value: scopeDriverId } : undefined),
    fetchAll("dvla_licence_checks", "driver_id, used_at, verification_result", driverIdFilter),
    fetchAll("admin_vehicle_register_v1", "vehicle_id, driver_id, mot_exempt, mot_operator_due, mot_certificate_expiry", driverIdFilter),
  ]);
  const scopedVehicleIdSet = new Set(vehicles.map((row) => String(row.id)));
  const scopedVehicleDocs = scopeDriverId
    ? vehicleDocs.filter((row) => scopedVehicleIdSet.has(String(row.vehicle_id)))
    : vehicleDocs;
  const motByVehicle = new Map(
    motRegister.map((row) => [
      String(row.vehicle_id),
      {
        exempt: row.mot_exempt === true,
        operatorDue: text(row.mot_operator_due),
      },
    ])
  );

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
    if (row.used_at && row.driver_id && String(row.verification_result || "").toLowerCase() === "valid") {
      officialDrivers.add(String(row.driver_id));
    }
  }

  const registerByDriver = new Map(register.map((row) => [String(row.driver_id), row]));
  const extendedByDriver = new Map(extended.filter((row) => !row.deleted_at).map((row) => [String(row.driver_id), row]));
  const complianceByDriver = new Map(compliance.map((row) => [String(row.driver_id), row]));
  const colourById = new Map(vehicleColors.map((row) => [String(row.id), text(row.name)]));
  const categoryById = new Map(vehicleCategories.map((row) => [String(row.id), text(row.name)]));
  const submitted = new Set(
    profiles
      .filter((row) => ["REVIEWED", "ACCEPTED"].includes(String(row.current_status || "").toUpperCase()))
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
  for (const doc of scopedVehicleDocs) {
    const ocr = fieldsOf(layers.get(String(doc.id))?.ocr_extracted);
    if (Object.keys(ocr).length) ocrByVehicleType.set(`${doc.vehicle_id}:${doc.document_type}`, ocr);
  }

  const statuses: DriverFleetStatus[] = [];
  for (const driver of drivers.filter((row) => !row.deleted_at)) {
    const driverId = String(driver.id);
    const profile = registerByDriver.get(driverId);
    const extra = extendedByDriver.get(driverId);
    const docsForDriver = driverDocs.filter((row) => String(row.driver_id) === driverId);
    const driverVehicles = vehicles
      .filter((row) => String(row.driver_id) === driverId && !row.deleted_at && String(row.status) === "active")
      .sort((left, right) => {
        const legalCount = (vehicleId: unknown) =>
          scopedVehicleDocs.filter(
            (doc) =>
              String(doc.vehicle_id) === String(vehicleId) &&
              doc.file_url &&
              ["phv_licence", "insurance_certificate", "mot_certificate", "v5c_logbook"].includes(String(doc.document_type))
          ).length;
        return legalCount(right.id) - legalCount(left.id) || String(right.updated_at || "").localeCompare(String(left.updated_at || ""));
      });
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
      profilePhotoApproved:
        String(driver.profile_photo_status || "") === "approved" && hasValidProfilePhotoFile(text(driver.profile_photo_url)),
      assessmentAccepted: submitted.has(driverId),
      documents: docsForDriver.map((row) => asDoc(row, layers)),
      vehicles: driverVehicles.map((vehicle) => ({
        vehicleId: String(vehicle.id),
        year: vehicle.year == null ? null : Number(vehicle.year),
        plate: text(vehicle.license_plate),
        firstRegistrationDate: text(vehicle.first_registration_date),
        documents: scopedVehicleDocs.filter((row) => String(row.vehicle_id) === String(vehicle.id)).map((row) => {
          const doc = asDoc(row, layers);
          if (doc.documentType === "v5c_logbook" && !doc.firstRegistrationDate) {
            doc.firstRegistrationDate = resolveOperationalDate({
              table: text(vehicle.first_registration_date),
            });
          }
          return doc;
        }),
      })),
      today,
    });

    const eligibleVehicle =
      evaluated.vehicles.find(
        (item) => item.compliant && !item.reasons.some((reason) => reason.code === "vehicle_year_policy")
      ) || evaluated.vehicles.find((item) => item.compliant);
    const vehicle =
      driverVehicles.find((item) => String(item.id) === eligibleVehicle?.vehicleId) || driverVehicles[0] || null;
    const vdocs = vehicle ? scopedVehicleDocs.filter((row) => String(row.vehicle_id) === String(vehicle.id)) : [];
    const dl = currentFile(docsForDriver, "driving_licence");
    const identity = currentFile(docsForDriver, "proof_of_identity");
    const identityReviewed = identityDocumentReviewed(dl, identity, layers);
    const assessmentAccepted = submitted.has(driverId);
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
    const missingPhotoSlots =
      driverVehicles.length === 0
        ? []
        : REQUIRED_VEHICLE_PHOTO_SLOTS.filter((slot) => !photoSlotSatisfiedByTypes(photoTypes, slot));
    let historical = false;
    const reviewedMandatory = [
      ...docsForDriver.filter(
        (doc) =>
          doc.file_url &&
          (String(doc.status) === "pending" || String(doc.status) === "approved") &&
          ([...LEGAL_DRIVER_DOCS, "proof_of_identity", "proof_of_address", "bank_statement"] as string[]).includes(String(doc.document_type))
      ),
      ...vdocs.filter(
        (doc) =>
          doc.file_url &&
          (String(doc.status) === "pending" || String(doc.status) === "approved") &&
          (LEGAL_VEHICLE_DOCS as readonly string[]).includes(String(doc.document_type))
      ),
    ];
    for (const doc of reviewedMandatory) {
      const documentId = String(doc.id);
      const ocr = fieldsOf(layers.get(documentId)?.ocr_extracted);
      const confirmed = fieldsOf(layers.get(documentId)?.admin_confirmed);
      if (contradictions(confirmed, ocr)) historical = true;
      if (String(ocr._classification_mismatch || "") === "true") historical = true;
    }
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
        classificationMismatch: String(ocr._classification_mismatch || "") === "true",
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
        driverAuthority: resolveDocumentAuthority({
          ocr: pco?.issuing_authority,
          table: text(docsForDriver.find((row) => row.document_type === "pco_licence")?.issuing_authority),
        }).value,
        vehicleAuthority: resolveDocumentAuthority({
          ocr: phv?.issuing_authority,
          table: text(
            vehicle
              ? scopedVehicleDocs.find((row) => String(row.vehicle_id) === String(vehicle.id) && row.document_type === "phv_licence")
                  ?.issuing_authority
              : null
          ),
        }).value,
        vehiclePlate: text(vehicle?.license_plate),
        firstRegistrationDate: text(v5c?.first_registration_date),
        licenceGrantDate: text(phv?.grant_date),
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
    const restrictionPairs: Array<{ code: string; message: string }> = [];
    if (!accountApproved) {
      restrictionPairs.push({
        code: "DRIVER_NOT_APPROVED",
        message: "Driver account is not approved and active.",
      });
    }
    for (const reason of evaluated.reasons) {
      if (reason.legal || reason.scope === "driver" || reason.scope === "vehicle") {
        restrictionPairs.push({ code: reason.code, message: reason.message });
      }
    }
    if (needsOfficialVerification) {
      restrictionPairs.push({
        code: "official_licence_verification_outstanding",
        message: "Official driving licence verification is outstanding.",
      });
    }
    if (missingPhotoSlots.length) {
      restrictionPairs.push({
        code: `${missingPhotoSlots[0]}_missing`,
        message: `Missing photographs: ${missingPhotoSlots.join(", ")}.`,
      });
    }
    if (pendingPhotos.length) {
      restrictionPairs.push({
        code: "VEHICLE_PHOTOS_UNAPPROVED",
        message: "Photographs are pending administrator approval.",
      });
    }
    if (
      vehicle &&
      !vehicleMatchesCommercialCatalogue({
        modelId: text(vehicle.model_id),
        categoryId: text(vehicle.category_id),
      })
    ) {
      restrictionPairs.push({
        code: "VEHICLE_MODEL_MISMATCH",
        message: "Vehicle model or category is not in the approved commercial catalogue.",
      });
    }
    for (const reason of evaluated.reasons) {
      if (reason.scope === "activation") restrictionPairs.push({ code: reason.code, message: reason.message });
    }

    const classificationReviewDocs = [...docsForDriver, ...vdocs].filter((doc) => {
      const ocr = fieldsOf(layers.get(String(doc.id))?.ocr_extracted);
      return classificationNeedsReview({
        documentType: String(doc.document_type),
        classifiedAs: ocr._classified_as,
        classificationMismatch: String(ocr._classification_mismatch || "") === "true",
        extractionStatus: ocr._extraction_status,
      });
    });
    const classificationReview = classificationReviewDocs.length > 0;
    if (classificationReview) needsAdminIntervention = true;
    for (const doc of classificationReviewDocs) {
      const contradicted = classificationContradictsDocument({
        documentType: String(doc.document_type),
        classifiedAs: fieldsOf(layers.get(String(doc.id))?.ocr_extracted)._classified_as,
        classificationMismatch: String(fieldsOf(layers.get(String(doc.id))?.ocr_extracted)._classification_mismatch || "") === "true",
        extractionStatus: fieldsOf(layers.get(String(doc.id))?.ocr_extracted)._extraction_status,
      });
      if (contradicted) continue;
      const label = String(doc.document_type || "document").replace(/_/g, " ");
      const reason = `${label} classification needs administrator review.`;
      if (!restrictionPairs.some((item) => item.code === "classification_needs_review" && item.message === reason)) {
        restrictionPairs.push({ code: "classification_needs_review", message: reason });
      }
    }
    if (needsAdminIntervention) {
      restrictionPairs.push({
        code: "administrator_review_required",
        message: "Administrator review is required.",
      });
    }
    const uniquePairs: Array<{ code: string; message: string }> = [];
    const seenPairs = new Set<string>();
    for (const pair of restrictionPairs) {
      const key = `${pair.code}|${pair.message}`;
      if (seenPairs.has(key)) continue;
      seenPairs.add(key);
      uniquePairs.push(pair);
    }
    const orderedPairs = prioritizeRestrictionPairs(uniquePairs);
    const restrictionReasons = orderedPairs.map((item) => item.message);
    const restrictionReasonCodes = orderedPairs.map((item) => item.code);

    const remainingPhotoItems = pendingPhotos.length + missingPhotoSlots.length;
    const remainingDriverItems = legalUploadReasons.length;
    const remainingOfficialItems = needsOfficialVerification ? 1 : 0;
    const remainingAdminItems =
      pendingMandatory.filter((doc) => String(doc.status) === "pending").length +
      (needsAdminIntervention ? 1 : 0);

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
    } else if (pendingMandatory.length > 0 && accountApproved) {
      nextAction = "Administrator review";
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

    const selectedVehicleEval = evaluated.vehicles.find((item) => item.vehicleId === String(vehicle?.id));
    const legalStatusReasons = [
      ...evaluated.reasons.filter((reason) => reason.scope === "driver" || reason.code === "no_vehicle"),
      ...(selectedVehicleEval?.reasons || []),
    ];
    const legalReview = legalStatusReasons.some((reason) => isLegalReviewReason(reason.code));
    const pendingReview = pendingMandatory.length > 0 || classificationReview || legalReview;
    const profilePhotoFileValid = hasValidProfilePhotoFile(text(driver.profile_photo_url));
    const profilePhotoApproved =
      String(driver.profile_photo_status || "") === "approved" && profilePhotoFileValid;
    const commercialReview = pendingPhotos.length > 0 || missingPhotoSlots.length > 0 || !profilePhotoApproved;
    const remainingActions =
      remainingAdminItems + remainingDriverItems + remainingPhotoItems + remainingOfficialItems;
    const mot = vehicle ? motByVehicle.get(String(vehicle.id)) : undefined;
    const identitySatisfiedByLicence = Boolean(dl?.file_url) && String(dl?.status || "").toLowerCase() === "approved";
    const documentSummary = buildDocumentSummary({
      driverDocs: docsForDriver.map((doc) => ({
        document_type: text(doc.document_type),
        status: text(doc.status),
        expiry_date: text(doc.expiry_date),
      })),
      vehicleDocs: vdocs.map((doc) => ({
        document_type: text(doc.document_type),
        status: text(doc.status),
        expiry_date: text(doc.expiry_date),
      })),
      motExempt: mot?.exempt === true,
      motComplianceDue: mot?.exempt === true ? null : mot?.operatorDue || null,
      identitySatisfiedByLicence,
    });
    const invalidFailure = isInvalidComplianceFailure(legalStatusReasons);
    const systemIssue = [...docsForDriver, ...vdocs].some((doc) => {
      const extraction = String(fieldsOf(layers.get(String(doc.id))?.ocr_extracted)._extraction_status || "").toUpperCase();
      return extraction === "FAILED" || extraction === "ERROR" || extraction === "OCR_FAILED";
    });
    const photographsReady = profilePhotoApproved && photosApproved && driverVehicles.length > 0;
    const vehicleYearAccepted =
      vehicle?.year != null && isAcceptedVehicleYear(Number(vehicle.year), new Date(`${today}T12:00:00Z`));
    const catalogueAccepted = vehicle
      ? vehicleMatchesCommercialCatalogue({
          modelId: text(vehicle.model_id),
          categoryId: text(vehicle.category_id),
        })
      : driverVehicles.length === 0;
    const commercialReady = commercialStandardsReady({
      photographsReady,
      profilePhotoApproved,
      profilePhotoFileValid,
      vehicleYearAccepted,
      bookingVehicleAccepted: catalogueAccepted,
    });
    const unified = decideUnifiedEligibility({
      accountStatus: getDriverAccountStatus({
        status: String(driver.status || ""),
        is_approved: driver.is_approved === true,
        onboarding_status: "",
      }),
      isActive: driver.is_active === true,
      isApproved: driver.is_approved === true,
      currentlyCompliant: evaluated.currentlyCompliant,
      activationReady: evaluated.eligibleForActivation && assessmentAccepted,
      pendingReview,
      invalidFailure,
      restrictionReasons,
      photographsReady,
      commercialStandardsReady: commercialReady,
    });
    const lifecycleCategory = classifyDriverLifecycle({
      status: text(driver.status),
      is_approved: driver.is_approved === true,
      is_active: driver.is_active === true,
      jobEligibility: unified.jobEligibility,
    });
    const owner = attentionActionOwner({
      lifecycleCategory,
      needsAdminIntervention,
      needsDriverUpload,
      needsPhotoUpload: missingPhotoSlots.length > 0,
      pendingReview: pendingReview || commercialReview,
      remainingAdminItems,
      remainingDriverItems,
      remainingPhotoItems,
      remainingOfficialItems,
      internalRemediationOpen: evaluated.internalRemediationOpen,
      jobEligibility: unified.jobEligibility,
    });
    const attention = needsAttentionReasons({
      restrictionReasons,
      restrictionReasonCodes,
      remainingOfficialItems,
      internalRemediationOpen: evaluated.internalRemediationOpen,
      remainingAdminItems,
      remainingDriverItems,
      remainingPhotoItems,
      actionOwner: owner,
    });

    const fullName = [text(driver.first_name), text(driver.last_name)].filter(Boolean).join(" ") || null;
    const catalogue = catalogueVehicleLabel(vehicle);
    const vehicleMake = catalogue.make;
    const vehicleModel = catalogue.model;
    const vehicleMakeModel = catalogue.makeModel;
    statuses.push({
      driverId,
      driverCode: text(driver.driver_code),
      fullName,
      phone: text(driver.phone),
      email: text(driver.email),
      profilePhotoUrl: text(driver.profile_photo_url),
      vehicleId: vehicle ? String(vehicle.id) : null,
      vehicleMake,
      vehicleModel,
      vehicleYear: vehicle?.year == null ? null : Number(vehicle.year),
      vehicleMakeModel,
      vehicleRegistration: text(vehicle?.license_plate),
      vehicleColour: vehicle
        ? colourById.get(String(vehicle.color_id || "")) || text(ocrByVehicleType.get(`${vehicle.id}:v5c_logbook`)?.vehicle_colour) || null
        : null,
      vehicleCategory:
        (vehicle && Array.isArray(vehicle.allowed_categories) ? vehicle.allowed_categories.map(String).filter(Boolean).join(", ") : null) ||
        (vehicle ? categoryById.get(String(vehicle.category_id || "")) || null : null),
      historicalApprovalConflict: historical,
      remainingActions,
      documentsMandatoryValid: documentSummary.documents_mandatory_valid,
      documentsMandatoryApplicable: documentSummary.documents_mandatory_applicable,
      documentsPhotoValid: documentSummary.documents_photo_valid,
      documentsPhotoRequired: documentSummary.documents_photo_required,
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
      photosApproved,
      needsPhotoUpload: missingPhotoSlots.length > 0,
      needsOfficialVerification,
      needsAdminIntervention,
      needsDriverUpload,
      restrictedLive: !liveCanReceiveJobs,
      restrictedIfEnforced: !evaluated.jobEligibleIfEnforced,
      restrictionReasons,
      restrictionReasonCodes,
      primaryProblemDocumentId: pickPrimaryProblemDocument({
        reasons: restrictionReasons,
        driverDocs: docsForDriver,
        vehicleDocs: vdocs,
      }).documentId,
      primaryProblemDocumentType: pickPrimaryProblemDocument({
        reasons: restrictionReasons,
        driverDocs: docsForDriver,
        vehicleDocs: vdocs,
      }).documentType,
      liveRestrictionReasons,
      nextAction,
      activationDistance,
      remainingAdminItems,
      remainingDriverItems,
      remainingPhotoItems,
      remainingOfficialItems,
      pendingReview,
      accountStatus: unified.accountStatus,
      complianceStatus: decideLegalComplianceStatus({
        currentlyCompliant: evaluated.currentlyCompliant,
        pendingReview,
        invalidFailure,
      }),
      jobEligibility: unified.jobEligibility,
      assessmentAccepted,
      driverAuthority: displayAuthority(
        resolveDocumentAuthority({
          official: fieldsOf(layers.get(String(docsForDriver.find((row) => row.document_type === "pco_licence")?.id))?.officially_verified).issuing_authority,
          confirmed: fieldsOf(layers.get(String(docsForDriver.find((row) => row.document_type === "pco_licence")?.id))?.admin_confirmed).issuing_authority,
          declared: fieldsOf(layers.get(String(docsForDriver.find((row) => row.document_type === "pco_licence")?.id))?.declared).issuing_authority,
          table: text(docsForDriver.find((row) => row.document_type === "pco_licence")?.issuing_authority),
        }).value
      ),
      vehicleAuthority: displayAuthority(
        resolveDocumentAuthority({
          official: vehicle ? fieldsOf(layers.get(String(vdocs.find((row) => row.document_type === "phv_licence")?.id))?.officially_verified).issuing_authority : null,
          confirmed: vehicle ? fieldsOf(layers.get(String(vdocs.find((row) => row.document_type === "phv_licence")?.id))?.admin_confirmed).issuing_authority : null,
          declared: vehicle ? fieldsOf(layers.get(String(vdocs.find((row) => row.document_type === "phv_licence")?.id))?.declared).issuing_authority : null,
          table: text(vdocs.find((row) => row.document_type === "phv_licence")?.issuing_authority),
        }).value
      ),
      workQueueBucket: workQueueBucketFor({
        nextAction,
        needsAdminIntervention,
        needsDriverUpload,
        needsPhotoUpload: missingPhotoSlots.length > 0,
        needsOfficialVerification,
        pendingReview: pendingReview || commercialReview,
        systemIssue,
        jobEligibility: unified.jobEligibility,
        currentlyCompliant: evaluated.currentlyCompliant,
        remainingAdminItems,
        remainingDriverItems,
        remainingPhotoItems,
      }),
      actionCategory: actionCategoryFor({
        workQueueBucket: workQueueBucketFor({
          nextAction,
          needsAdminIntervention,
          needsDriverUpload,
          needsPhotoUpload: missingPhotoSlots.length > 0,
          needsOfficialVerification,
          pendingReview: pendingReview || commercialReview,
          systemIssue,
          jobEligibility: unified.jobEligibility,
          currentlyCompliant: evaluated.currentlyCompliant,
          remainingAdminItems,
          remainingDriverItems,
          remainingPhotoItems,
        }),
        pendingReview,
        needsAdminIntervention,
        needsDriverUpload,
        needsPhotoUpload: missingPhotoSlots.length > 0,
        needsOfficialVerification,
        systemIssue,
        nextAction,
      }),
      eligibilitySource: "admin-typescript",
      lifecycleCategory,
      remainingOperationalBlockers: operationalBlockerCount(restrictionReasons, restrictionReasonCodes),
      nonBlockingProblemCount: Math.max(0, remainingActions - operationalBlockerCount(restrictionReasons, restrictionReasonCodes)),
      needsAttention: attention.length > 0,
      needsAttentionReasons: attention,
      defaultDailyQueue: isDailyAdminDecision({ lifecycleCategory, actionOwner: owner }),
      internalRemediationOpen: evaluated.internalRemediationOpen,
      photographsReady,
      commercialStandardsReady: commercialReady,
      remainingAdministrativeActions: remainingAdminItems + remainingOfficialItems + pendingPhotos.length,
      attentionActionOwner: owner,
    });
  }

  const sqlFleet =
    process.env.PHASE6_SKIP_SQL_OVERLAY === "1"
      ? null
      : scopeDriverId
        ? new Map(
            [[scopeDriverId, await loadSqlDriverEligibility(scopeDriverId)]].filter(
              (entry): entry is [string, SqlFleetRow] => Boolean(entry[1])
            )
          )
        : await loadSqlFleetEligibility();
  const docsByDriver = new Map<string, Json[]>();
  for (const doc of driverDocs) {
    const id = String(doc.driver_id);
    const list = docsByDriver.get(id) || [];
    list.push(doc);
    docsByDriver.set(id, list);
  }
  const overlaid = statuses.map((row) => {
    const sql = sqlFleet?.get(row.driverId);
    const sqlReasons = sqlRestrictionMessages(sql?.restriction_reasons);
    const sqlCodes = sqlRestrictionCodes(sql?.restriction_reasons);
    const overlayAccount = sql?.account_status || row.accountStatus;
    const overlayEligibility = sql?.job_eligibility || row.jobEligibility;
    const next = sql
      ? {
          ...row,
          accountStatus: overlayAccount,
          complianceStatus: row.complianceStatus,
          jobEligibility: overlayEligibility,
          currentlyCompliant: sql.currently_compliant === true,
          canReceiveJobsIfEnforced: overlayEligibility === "Ready",
          lifecycleCategory: classifyDriverLifecycle({
            status:
              overlayAccount === "Approved / Active"
                ? "approved"
                : overlayAccount === "Pending Review"
                  ? "pending_approval"
                  : overlayAccount === "Suspended"
                    ? "suspended"
                    : overlayAccount === "Inactive"
                      ? "inactive"
                      : "draft",
            is_approved: overlayAccount === "Approved / Active",
            is_active: overlayAccount === "Approved / Active",
            jobEligibility: overlayEligibility,
          }),
          eligibilitySource: "admin_fleet_eligibility_v1" as const,
          restrictionReasons: (() => {
            const keptTs = (row.restrictionReasonCodes || [])
              .map((code, index) => ({ code, message: row.restrictionReasons[index] || classifyBlocker(code).recommendedAction }))
              .filter((pair) => {
                const category = classifyBlocker(pair.code).category;
                return category === "COMMERCIAL" || category === "INTERNAL" || category === "INFORMATIONAL" || pair.code === "classification_needs_review" || pair.code === "administrator_review_required";
              });
            const sqlPairs = sqlCodes.map((code, index) => ({
              code,
              message: sqlReasons[index] || classifyBlocker(code).recommendedAction,
            }));
            const merged = prioritizeRestrictionPairs([...sqlPairs, ...keptTs]);
            return merged.map((pair) => pair.message);
          })(),
          restrictionReasonCodes: (() => {
            const keptTs = (row.restrictionReasonCodes || []).filter((code) => {
              const category = classifyBlocker(code).category;
              return category === "COMMERCIAL" || category === "INTERNAL" || category === "INFORMATIONAL" || code === "classification_needs_review" || code === "administrator_review_required";
            });
            return prioritizeRestrictionPairs(
              [...sqlCodes.map((code) => ({ code, message: code })), ...keptTs.map((code) => ({ code, message: code }))]
            ).map((pair) => pair.code);
          })(),
        }
      : row;
    const overlayVehicleDocs = row.vehicleId
      ? scopedVehicleDocs.filter((doc) => String(doc.vehicle_id) === String(row.vehicleId))
      : [];
    const primary = pickPrimaryProblemDocument({
      reasons: next.restrictionReasons,
      driverDocs: docsByDriver.get(row.driverId) || [],
      vehicleDocs: overlayVehicleDocs,
    });
    const workQueueBucket = workQueueBucketFor({
      nextAction: next.nextAction,
      needsAdminIntervention: next.needsAdminIntervention,
      needsDriverUpload: next.needsDriverUpload,
      needsPhotoUpload: next.needsPhotoUpload,
      needsOfficialVerification: next.needsOfficialVerification,
      pendingReview: next.pendingReview,
      systemIssue: next.workQueueBucket === "System Issues",
      jobEligibility: next.jobEligibility,
      currentlyCompliant: next.currentlyCompliant,
      remainingAdminItems: next.remainingAdminItems,
      remainingDriverItems: next.remainingDriverItems,
      remainingPhotoItems: next.remainingPhotoItems,
    });
    const remainingOperationalBlockers = operationalBlockerCount(next.restrictionReasons, next.restrictionReasonCodes);
    const owner = attentionActionOwner({
      lifecycleCategory: next.lifecycleCategory,
      needsAdminIntervention: next.needsAdminIntervention,
      needsDriverUpload: next.needsDriverUpload,
      needsPhotoUpload: next.needsPhotoUpload,
      pendingReview: next.pendingReview || (next.remainingPhotoItems || 0) > 0,
      remainingAdminItems: next.remainingAdminItems,
      remainingDriverItems: next.remainingDriverItems,
      remainingPhotoItems: next.remainingPhotoItems,
      remainingOfficialItems: next.remainingOfficialItems,
      internalRemediationOpen: next.internalRemediationOpen,
      jobEligibility: next.jobEligibility,
    });
    const attention = needsAttentionReasons({
      restrictionReasons: next.restrictionReasons,
      restrictionReasonCodes: next.restrictionReasonCodes,
      remainingOfficialItems: next.remainingOfficialItems,
      internalRemediationOpen: next.internalRemediationOpen,
      remainingAdminItems: next.remainingAdminItems,
      remainingDriverItems: next.remainingDriverItems,
      remainingPhotoItems: next.remainingPhotoItems,
      actionOwner: owner,
    });
    return {
      ...next,
      remainingOperationalBlockers,
      nonBlockingProblemCount: Math.max(0, (next.remainingActions || 0) - remainingOperationalBlockers),
      needsAttention: attention.length > 0,
      needsAttentionReasons: attention,
      defaultDailyQueue: isDailyAdminDecision({ lifecycleCategory: next.lifecycleCategory, actionOwner: owner }),
      attentionActionOwner: owner,
      remainingAdministrativeActions: next.remainingAdminItems + next.remainingOfficialItems + (next.remainingPhotoItems || 0),
      primaryProblemDocumentId: primary.documentId || next.primaryProblemDocumentId,
      primaryProblemDocumentType: primary.documentType || next.primaryProblemDocumentType,
      workQueueBucket,
      actionCategory: actionCategoryFor({
        workQueueBucket,
        pendingReview: next.pendingReview,
        needsAdminIntervention: next.needsAdminIntervention,
        needsDriverUpload: next.needsDriverUpload,
        needsPhotoUpload: next.needsPhotoUpload,
        needsOfficialVerification: next.needsOfficialVerification,
        systemIssue: next.workQueueBucket === "System Issues",
        nextAction: next.nextAction,
      }),
    };
  });

  return overlaid.sort(compareWorkQueueRows);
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
    jobReady: count((row) => row.jobEligibility === "Ready"),
    jobRestricted: count((row) => row.jobEligibility === "Restricted"),
    jobNotEligible: count((row) => row.jobEligibility === "Not Eligible"),
    compliant: count((row) => row.complianceStatus === "Compliant"),
    needsReview: count((row) => row.complianceStatus === "Needs Review"),
    nonCompliant: count((row) => row.complianceStatus === "Non-Compliant"),
    adminReviewExclusive: count((row) => row.workQueueBucket === "Admin Review Required"),
    driverActionExclusive: count((row) => row.workQueueBucket === "Driver Action Required"),
    officialVerificationExclusive: count((row) => row.workQueueBucket === "Official Verification Required"),
    remainingAdminItems: statuses.reduce((sum, row) => sum + row.remainingAdminItems, 0),
    remainingDriverItems: statuses.reduce((sum, row) => sum + row.remainingDriverItems, 0),
    remainingPhotoItems: statuses.reduce((sum, row) => sum + row.remainingPhotoItems, 0),
    remainingOfficialItems: statuses.reduce((sum, row) => sum + row.remainingOfficialItems, 0),
    systemIssues: count((row) => row.workQueueBucket === "System Issues"),
    administratorDecisionRequired: count((row) => row.actionCategory === "Administrator decision required"),
    driverUploadRequired: count((row) => row.actionCategory === "Driver upload required"),
    officialVerificationRequired: count((row) => row.actionCategory === "Official verification required"),
    technicalOcrIssue: count((row) => row.actionCategory === "Technical/OCR issue"),
    informationalOnly: count((row) => row.actionCategory === "Informational only"),
    noActionRequired: count((row) => row.actionCategory === "No action required"),
    activeReady: count((row) => row.lifecycleCategory === "active_ready"),
    activeNotReady: count((row) => row.lifecycleCategory === "active_not_ready"),
    pendingApproval: count((row) => row.lifecycleCategory === "pending_approval"),
    incompleteApplication: count((row) => row.lifecycleCategory === "incomplete"),
    inactive: count((row) => row.lifecycleCategory === "inactive"),
    suspended: count((row) => row.lifecycleCategory === "suspended"),
    dailyAdminDecisions: count((row) => row.defaultDailyQueue),
    needsAttention: count((row) => row.needsAttention),
  };
}

export async function loadDriverFleetStatus(driverId: string) {
  const rows = await computeFleetDriverStatuses(driverId);
  const row = rows.find((item) => item.driverId === driverId) || null;
  if (row) patchFleetCacheRow(row);
  return row;
}
