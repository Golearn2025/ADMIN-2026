import type { DriverFleetStatus } from "./fleet-driver-status";
import { countSlots, type Dossier, type DossierCounts } from "./dossier";
import { canonicalAuthority } from "@/lib/document-intelligence/authority-catalogue";
import type { DriverReview, ReviewedDocument } from "./review-engine";
import { classifyBlocker } from "@/lib/eligibility/blocker-catalog";
import { classifyDriverLifecycle, isDailyAdminDecision, type AttentionActionOwner } from "@/lib/eligibility/driver-lifecycle";
import type { AccountStatusLabel, ComplianceStatusLabel, JobEligibilityLabel } from "@/lib/eligibility/unified-decision";

const ACCOUNT_STATUS: Record<string, string> = {
  "Approved / Active": "approved",
  "Pending Review": "pending_approval",
  Suspended: "suspended",
  Inactive: "inactive",
};

/** The SQL decision replaces every operational field. TypeScript output survives only as follow-up notes. */
/** The validated authority shown everywhere: the saved value when recognised, otherwise the SQL bucket. */
export function validatedAuthority(saved: string | null | undefined, resolved?: string | null) {
  return canonicalAuthority(saved, "pco_licence") || (resolved && resolved !== "Other" ? canonicalAuthority(resolved, "pco_licence") : null);
}

export function dossierListSummary(dossier: Dossier) {
  const papers = countSlots(dossier.slots.filter((slot) => slot.category !== "photos"));
  const photos = countSlots(dossier.slots.filter((slot) => slot.category === "photos" && slot.vehicleId));
  const labels = (state: string) => dossier.slots.filter((slot) => slot.state === state).map((slot) => slot.label);
  const t = dossier.totals;
  return {
    documents_uploaded_count: t.uploaded,
    documents_approved_count: t.approved,
    documents_missing_count: t.missing,
    documents_optional_missing_count: t.optionalMissing,
    documents_expired_count: t.expired,
    documents_pending_count: t.pending,
    documents_rejected_count: t.rejected,
    documents_exempt_count: t.exempt,
    documents_driver_uploaded: dossier.slots.filter((slot) => !slot.vehicleId && slot.documentType !== "profile_photo" && slot.uploaded).length,
    documents_vehicle_uploaded: dossier.slots.filter((slot) => slot.category === "vehicle" && slot.uploaded).length,
    documents_photo_uploaded: photos.uploaded,
    documents_photo_valid: photos.complete,
    documents_photo_required: photos.applicable,
    documents_mandatory_applicable: papers.applicable,
    documents_mandatory_valid: papers.complete,
    documents_total_positions: t.total,
    documents_summary_label: `${papers.complete}/${papers.applicable}`,
    documents_missing_labels: labels("missing"),
    documents_optional_missing_labels: labels("optional_missing"),
    documents_expired_labels: labels("expired"),
  };
}

export function applySqlDecision(row: DriverFleetStatus, review: DriverReview, dossier: DossierCounts, detail?: { dossier: Dossier; documents: ReviewedDocument[] }): DriverFleetStatus {
  const sql = review.eligibility;
  if (!sql) return row;
  const { blockers, quality } = review;
  const active = sql.accountStatus === "Approved / Active";
  const ready = sql.jobEligibility === "Ready";
  const admin = blockers.filter((item) => item.owner === "Admin");
  const driver = blockers.filter((item) => item.owner === "Driver");
  const photos = blockers.filter((item) => item.documentType?.includes("photo"));
  const photoUploads = photos.filter((item) => item.owner === "Driver").length;
  const adminDocs = admin.filter((item) => !photos.includes(item)).length;
  const driverDocs = driver.length - photoUploads;
  const lifecycleCategory = classifyDriverLifecycle({
    status: ACCOUNT_STATUS[sql.accountStatus] || "draft",
    is_approved: active,
    is_active: active,
    jobEligibility: sql.jobEligibility,
  });
  const internal = (row.restrictionReasonCodes || [])
    .map((code, index) => ({ code, message: row.restrictionReasons[index] || classifyBlocker(code).recommendedAction }))
    .filter(({ code }) => ["INTERNAL", "INFORMATIONAL"].includes(classifyBlocker(code).category));
  const info = sql.reasons.filter((reason) => reason.severity === "info");
  const pairs = [
    ...blockers.map((item) => ({ code: item.code, message: `${item.documentLabel}: ${item.reason}` })),
    ...info,
    ...internal.filter((item) => !info.some((reason) => reason.code === item.code)),
  ];
  const followUp = quality.length > 0 || row.needsOfficialVerification || row.internalRemediationOpen;
  const inQueue = ["active_ready", "active_not_ready", "pending_approval"].includes(lifecycleCategory);
  const owner: AttentionActionOwner = !inQueue
    ? "No Action Required"
    : admin.length && driver.length
      ? "Both"
      : admin.length
        ? "Admin Action Required"
        : driver.length
          ? "Driver Action Required"
          : followUp
            ? "Internal Follow-up"
            : "No Action Required";
  const first = blockers[0];
  const attention = inQueue ? pairs.slice(0, blockers.length).map((pair) => pair.message) : [];
  const authority = (value: string | null, fallback: string | null, type: string) => {
    if (!detail) return validatedAuthority(fallback, value);
    const doc = detail.documents.find((item) => item.document.documentType === type && (type === "pco_licence" || item.document.vehicleId === sql.vehicleId));
    return validatedAuthority(doc?.fields.find((field) => field.key === "issuing_authority")?.operational, value);
  };
  const summary = detail ? dossierListSummary(detail.dossier) : undefined;

  return {
    ...row,
    accountStatus: sql.accountStatus as AccountStatusLabel,
    complianceStatus: sql.complianceStatus as ComplianceStatusLabel,
    jobEligibility: sql.jobEligibility as JobEligibilityLabel,
    accountApproved: active,
    currentlyCompliant: sql.currentlyCompliant,
    pendingReview: sql.pendingReview,
    commercialStandardsReady: review.commercialStandardsReady === true,
    canReceiveJobsIfEnforced: ready,
    restrictedIfEnforced: !ready,
    activationReady: sql.complianceStatus === "Compliant" && review.commercialStandardsReady === true,
    documentsApproved: sql.complianceStatus === "Compliant",
    driverAuthority: authority(sql.driverAuthority, row.driverAuthority, "pco_licence"),
    vehicleAuthority: authority(sql.vehicleAuthority, row.vehicleAuthority, "phv_licence"),
    eligibilitySource: "admin_fleet_eligibility_v1",
    lifecycleCategory,
    restrictionReasons: pairs.map((pair) => pair.message),
    restrictionReasonCodes: pairs.map((pair) => pair.code),
    remainingOperationalBlockers: blockers.length,
    remainingActions: blockers.length,
    remainingAdminItems: adminDocs,
    remainingDriverItems: driverDocs,
    remainingPhotoItems: photos.length,
    remainingAdministrativeActions: admin.length,
    nonBlockingProblemCount: quality.length,
    historicalApprovalConflict: false,
    needsAdminIntervention: admin.length > 0,
    needsDriverUpload: driverDocs > 0,
    needsPhotoUpload: photoUploads > 0,
    photosOnly: blockers.length > 0 && photos.length === blockers.length,
    needsAttention: attention.length > 0,
    needsAttentionReasons: attention,
    attentionActionOwner: owner,
    defaultDailyQueue: isDailyAdminDecision({ lifecycleCategory, actionOwner: owner }),
    primaryProblemDocumentId: first?.documentId || null,
    primaryProblemDocumentType: first?.documentType || null,
    nextAction: first ? first.action : "No administrator action",
    activationDistance: ready ? 0 : (driver.length ? 50 : 10) + blockers.length,
    workQueueBucket: admin.length ? "Admin Review Required" : driver.length ? "Driver Action Required" : row.needsOfficialVerification ? "Official Verification Required" : "No Action Required",
    actionCategory: admin.length ? "Administrator decision required" : driver.length ? "Driver upload required" : followUp ? "Informational only" : "No action required",
    blockers,
    qualityIssues: quality,
    workQueueGroups: review.groups,
    dossierCounts: dossier,
    motExempt: sql.motExempt,
    ...(summary ? {
      dossierSummary: summary,
      documentsMandatoryValid: summary.documents_mandatory_valid,
      documentsMandatoryApplicable: summary.documents_mandatory_applicable,
      documentsPhotoValid: summary.documents_photo_valid,
      documentsPhotoRequired: summary.documents_photo_required,
    } : {}),
  };
}
