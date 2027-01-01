import type { DriverFleetStatus, FleetStatusSummary } from "@/lib/compliance/fleet-driver-status";
import { fleetIdentityMatchesSearch } from "@/lib/compliance/work-queue";
import { isEligibilityEnforcementEnabled } from "@/lib/eligibility/enforcement";

export type WorkQueueListRow = Pick<
  DriverFleetStatus,
  | "driverId"
  | "vehicleId"
  | "driverCode"
  | "fullName"
  | "phone"
  | "email"
  | "profilePhotoUrl"
  | "vehicleMakeModel"
  | "vehicleYear"
  | "vehicleRegistration"
  | "driverAuthority"
  | "vehicleAuthority"
  | "currentlyCompliant"
  | "activationReady"
  | "liveCanReceiveJobs"
  | "photosOnly"
  | "needsOfficialVerification"
  | "needsAdminIntervention"
  | "needsDriverUpload"
  | "needsPhotoUpload"
  | "nextAction"
  | "activationDistance"
  | "restrictionReasons"
  | "restrictionReasonCodes"
  | "jobEligibility"
  | "complianceStatus"
  | "accountStatus"
  | "workQueueBucket"
  | "primaryProblemDocumentId"
  | "primaryProblemDocumentType"
  | "remainingAdminItems"
  | "remainingDriverItems"
  | "remainingPhotoItems"
  | "remainingOfficialItems"
  | "remainingActions"
  | "autoApprovableEligibleDocs"
  | "historicalApprovalConflict"
  | "actionCategory"
  | "lifecycleCategory"
  | "remainingOperationalBlockers"
  | "nonBlockingProblemCount"
  | "needsAttention"
  | "needsAttentionReasons"
  | "defaultDailyQueue"
  | "photographsReady"
  | "commercialStandardsReady"
  | "remainingAdministrativeActions"
  | "attentionActionOwner"
  | "documentsMandatoryValid"
  | "documentsMandatoryApplicable"
  | "documentsPhotoValid"
  | "documentsPhotoRequired"
> & {
  primaryReasonCode?: string | null;
  blockingReasonCount?: number;
} & Partial<Pick<DriverFleetStatus, "blockers" | "qualityIssues" | "workQueueGroups" | "dossierCounts" | "motExempt">>;

export type WorkQueueFilters = {
  bucket?: string;
  search?: string;
  jobEligibility?: string;
  complianceStatus?: string;
  authority?: string;
  documentType?: string;
  problemType?: string;
  severity?: string;
  actionOwner?: string;
  historicalConflict?: string;
  blockerCount?: string;
  quick?: string;
};

export function toWorkQueueListRow(row: DriverFleetStatus): WorkQueueListRow {
  return {
    driverId: row.driverId,
    vehicleId: row.vehicleId,
    driverCode: row.driverCode,
    fullName: row.fullName,
    phone: row.phone,
    email: row.email,
    profilePhotoUrl: row.profilePhotoUrl,
    vehicleMakeModel: row.vehicleMakeModel,
    vehicleYear: row.vehicleYear,
    vehicleRegistration: row.vehicleRegistration,
    driverAuthority: row.driverAuthority,
    vehicleAuthority: row.vehicleAuthority,
    currentlyCompliant: row.currentlyCompliant,
    activationReady: row.activationReady,
    liveCanReceiveJobs: row.liveCanReceiveJobs,
    photosOnly: row.photosOnly,
    needsOfficialVerification: row.needsOfficialVerification,
    needsAdminIntervention: row.needsAdminIntervention,
    needsDriverUpload: row.needsDriverUpload,
    needsPhotoUpload: row.needsPhotoUpload,
    nextAction: row.nextAction,
    activationDistance: row.activationDistance,
    restrictionReasons: row.restrictionReasons,
    restrictionReasonCodes: row.restrictionReasonCodes,
    primaryReasonCode: row.restrictionReasonCodes?.[0] || null,
    jobEligibility: row.jobEligibility,
    complianceStatus: row.complianceStatus,
    accountStatus: row.accountStatus,
    workQueueBucket: row.workQueueBucket,
    primaryProblemDocumentId: row.primaryProblemDocumentId,
    primaryProblemDocumentType: row.primaryProblemDocumentType,
    remainingAdminItems: row.remainingAdminItems,
    remainingDriverItems: row.remainingDriverItems,
    remainingPhotoItems: row.remainingPhotoItems,
    remainingOfficialItems: row.remainingOfficialItems,
    remainingActions: row.remainingActions,
    autoApprovableEligibleDocs: row.autoApprovableEligibleDocs,
    historicalApprovalConflict: row.historicalApprovalConflict,
    actionCategory: row.actionCategory,
    lifecycleCategory: row.lifecycleCategory,
    remainingOperationalBlockers: row.remainingOperationalBlockers,
    nonBlockingProblemCount: row.nonBlockingProblemCount,
    needsAttention: row.needsAttention,
    needsAttentionReasons: row.needsAttentionReasons,
    defaultDailyQueue: row.defaultDailyQueue,
    photographsReady: row.photographsReady,
    commercialStandardsReady: row.commercialStandardsReady,
    remainingAdministrativeActions: row.remainingAdministrativeActions,
    attentionActionOwner: row.attentionActionOwner,
    documentsMandatoryValid: row.documentsMandatoryValid,
    documentsMandatoryApplicable: row.documentsMandatoryApplicable,
    documentsPhotoValid: row.documentsPhotoValid,
    documentsPhotoRequired: row.documentsPhotoRequired,
    blockingReasonCount: row.restrictionReasons.length,
    blockers: row.blockers,
    qualityIssues: row.qualityIssues,
    workQueueGroups: row.workQueueGroups,
    dossierCounts: row.dossierCounts,
    motExempt: row.motExempt,
  };
}

export function toIndividualDriverStatus(row: DriverFleetStatus): DriverFleetStatus {
  return {
    ...toWorkQueueListRow(row),
    vehicleMake: row.vehicleMake,
    vehicleModel: row.vehicleModel,
    documentsMandatoryValid: row.documentsMandatoryValid,
    documentsMandatoryApplicable: row.documentsMandatoryApplicable,
    documentsPhotoValid: row.documentsPhotoValid,
    documentsPhotoRequired: row.documentsPhotoRequired,
    accountApproved: row.accountApproved,
    documentsApproved: row.documentsApproved,
    mandatoryPresent: row.mandatoryPresent,
    identityReviewed: row.identityReviewed,
    officiallyVerified: row.officiallyVerified,
    liveAppVehicleEligible: row.liveAppVehicleEligible,
    liveDriverEligibility: row.liveDriverEligibility,
    canReceiveJobsIfEnforced: row.canReceiveJobsIfEnforced,
    photosApproved: row.photosApproved,
    restrictedLive: row.restrictedLive,
    restrictedIfEnforced: row.restrictedIfEnforced,
    liveRestrictionReasons: row.liveRestrictionReasons,
    pendingReview: row.pendingReview,
    vehicleColour: row.vehicleColour,
    vehicleCategory: row.vehicleCategory,
    assessmentAccepted: row.assessmentAccepted,
    eligibilitySource: row.eligibilitySource,
    lifecycleCategory: row.lifecycleCategory,
    remainingOperationalBlockers: row.remainingOperationalBlockers,
    nonBlockingProblemCount: row.nonBlockingProblemCount,
    needsAttention: row.needsAttention,
    needsAttentionReasons: row.needsAttentionReasons,
    defaultDailyQueue: row.defaultDailyQueue,
    photographsReady: row.photographsReady,
    commercialStandardsReady: row.commercialStandardsReady,
    remainingAdministrativeActions: row.remainingAdministrativeActions,
    attentionActionOwner: row.attentionActionOwner,
    internalRemediationOpen: row.internalRemediationOpen,
  };
}

export function workQueueSeverity(row: {
  liveCanReceiveJobs?: boolean;
  jobEligibility?: string;
  workQueueBucket?: string;
}): "critical" | "high" | "medium" | "low" {
  if (row.liveCanReceiveJobs && row.jobEligibility && row.jobEligibility !== "Ready") return "critical";
  if (row.jobEligibility === "Restricted" || row.jobEligibility === "Not Eligible") return "high";
  if (row.workQueueBucket === "Official Verification Required" || row.workQueueBucket === "Admin Review Required") {
    return "medium";
  }
  return "low";
}

function matchesQuick(row: DriverFleetStatus, quick: string) {
  const reasons = (row.restrictionReasons || []).join(" ").toLowerCase();
  if (quick === "live_risk") return row.liveCanReceiveJobs && row.jobEligibility !== "Ready";
  if (quick === "one_fix") return (row.remainingOperationalBlockers || 0) === 1;
  if (quick === "documents_missing") return reasons.includes("missing") || row.needsDriverUpload;
  if (quick === "mot") return reasons.includes("mot");
  if (quick === "insurance") return reasons.includes("insurance");
  if (quick === "authority") return reasons.includes("authority") || reasons.includes("licensing authority");
  if (quick === "historical") return row.historicalApprovalConflict;
  if (quick === "photos") return row.needsPhotoUpload || (row.remainingPhotoItems || 0) > 0;
  if (quick === "official") return row.needsOfficialVerification;
  if (quick === "first_registration") {
    return reasons.includes("first registration") || reasons.includes("cannot be calculated") || reasons.includes("grant or registration");
  }
  if (quick === "grant_date") return reasons.includes("grant date");
  return true;
}

export function filterWorkQueueRows(rows: DriverFleetStatus[], filters: WorkQueueFilters): DriverFleetStatus[] {
  const search = String(filters.search || "").trim();
  return rows.filter((row) => {
    if (search && !fleetIdentityMatchesSearch(row, search)) return false;
    if (!search && filters.bucket === "Daily Admin Decisions" && row.defaultDailyQueue !== true) return false;
    if (!search && filters.bucket && filters.bucket !== "Daily Admin Decisions" && (row.workQueueBucket || "Admin Review Required") !== filters.bucket) return false;
    if (filters.jobEligibility && row.jobEligibility !== filters.jobEligibility) return false;
    if (filters.complianceStatus && row.complianceStatus !== filters.complianceStatus) return false;
    if (
      filters.authority &&
      ![row.driverAuthority, row.vehicleAuthority].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(filters.authority!.toLowerCase())
      )
    ) {
      return false;
    }
    if (
      filters.documentType &&
      !String(row.primaryProblemDocumentType || "")
        .toLowerCase()
        .includes(filters.documentType.toLowerCase())
    ) {
      return false;
    }
      if (filters.blockerCount === "1" && (row.remainingOperationalBlockers || 0) !== 1) return false;
    if (filters.blockerCount === "2-3" && ![2, 3].includes(row.remainingOperationalBlockers || 0)) return false;
    if (filters.blockerCount === "4+" && (row.remainingOperationalBlockers || 0) < 4) return false;
    if (
      filters.problemType &&
      !(row.restrictionReasons || []).some((reason) => reason.toLowerCase().includes(filters.problemType!.toLowerCase()))
    ) {
      return false;
    }
    if (filters.actionOwner === "admin" && row.workQueueBucket !== "Admin Review Required") return false;
    if (filters.actionOwner === "driver" && row.workQueueBucket !== "Driver Action Required") return false;
    if (filters.actionOwner === "official" && row.workQueueBucket !== "Official Verification Required") return false;
    if (filters.actionOwner === "system" && row.workQueueBucket !== "System Issues") return false;
    if (filters.historicalConflict === "yes" && row.historicalApprovalConflict !== true) return false;
    if (filters.historicalConflict === "no" && row.historicalApprovalConflict === true) return false;
    if (filters.severity && workQueueSeverity(row) !== filters.severity) return false;
    if (filters.quick && !matchesQuick(row, filters.quick)) return false;
    return true;
  });
}

export function paginateRows<T>(rows: T[], page: number, pageSize: number) {
  const size = Math.min(25, Math.max(1, pageSize || 25));
  const current = Math.max(1, page || 1);
  const start = (current - 1) * size;
  return {
    page: current,
    pageSize: size,
    total: rows.length,
    pageCount: Math.max(1, Math.ceil(rows.length / size)),
    rows: rows.slice(start, start + size),
  };
}

export function compactFleetApiPayload(input: {
  source: string;
  summary: FleetStatusSummary;
  drivers: DriverFleetStatus[];
  filters?: WorkQueueFilters;
  page?: number;
  pageSize?: number;
  driverId?: string | null;
  unpaged?: boolean;
}) {
  if (input.driverId) {
    const driver = input.drivers.find((row) => row.driverId === input.driverId) || null;
    const index = input.drivers.findIndex((row) => row.driverId === input.driverId);
    return {
      source: input.source,
      enforcementEnabled: isEligibilityEnforcementEnabled(),
      liveEligibilityUsesLegacyRules: !isEligibilityEnforcementEnabled(),
      summary: input.summary,
      driver: driver ? toWorkQueueListRow(driver) : null,
      nextDriverId: index >= 0 ? input.drivers[index + 1]?.driverId || null : null,
      queueDriverIds: input.drivers.map((row) => row.driverId),
    };
  }
  const filtered = filterWorkQueueRows(input.drivers, input.filters || {});
  const page = input.unpaged
    ? {
        page: 1,
        pageSize: filtered.length || 1,
        total: filtered.length,
        pageCount: 1,
        rows: filtered,
      }
    : paginateRows(filtered, input.page || 1, input.pageSize || 25);
  return {
    source: input.source,
    enforcementEnabled: isEligibilityEnforcementEnabled(),
    liveEligibilityUsesLegacyRules: !isEligibilityEnforcementEnabled(),
    summary: input.summary,
    queue: page.rows.map(toWorkQueueListRow),
    page: page.page,
    pageSize: page.pageSize,
    total: page.total,
    pageCount: page.pageCount,
    exclusiveCounts: {
      adminReview: input.drivers.filter((row) => row.workQueueBucket === "Admin Review Required").length,
      driverAction: input.drivers.filter((row) => row.workQueueBucket === "Driver Action Required").length,
      officialVerification: input.drivers.filter((row) => row.workQueueBucket === "Official Verification Required").length,
      systemIssues: input.drivers.filter((row) => row.workQueueBucket === "System Issues").length,
      noAction: input.drivers.filter((row) => row.workQueueBucket === "No Action Required").length,
    },
    filterOptions: {
      authorities: [...new Set(input.drivers.flatMap((row) => [row.driverAuthority, row.vehicleAuthority]).filter(Boolean))].sort(),
      documentTypes: [...new Set(input.drivers.map((row) => row.primaryProblemDocumentType).filter(Boolean))].sort(),
    },
  };
}
