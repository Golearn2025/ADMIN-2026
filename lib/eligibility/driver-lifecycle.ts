import type { DriverAccountStatus } from "@/lib/features/drivers/account-status";
import { getDriverAccountStatus } from "@/lib/features/drivers/account-status";
import type { JobEligibilityLabel } from "@/lib/eligibility/unified-decision";

export type DriverLifecycleCategory =
  | "active_ready"
  | "active_not_ready"
  | "pending_approval"
  | "incomplete"
  | "inactive"
  | "suspended";

export type AttentionActionOwner =
  | "Admin Action Required"
  | "Driver Action Required"
  | "Both"
  | "Internal Follow-up"
  | "No Action Required";

export const DRIVER_LIFECYCLE_LABELS: Record<DriverLifecycleCategory, string> = {
  active_ready: "Active & Ready",
  active_not_ready: "Active – Not Ready",
  pending_approval: "Pending Approval",
  incomplete: "Incomplete",
  inactive: "Inactive",
  suspended: "Suspended",
};

export type DriverLifecycleInput = {
  status?: string | null;
  is_approved?: boolean | null;
  is_active?: boolean | null;
  onboarding_status?: string | null;
  jobEligibility?: JobEligibilityLabel | string | null;
};

export function classifyDriverLifecycle(input: DriverLifecycleInput): DriverLifecycleCategory {
  const account = getDriverAccountStatus({
    status: String(input.status || ""),
    is_approved: input.is_approved === true,
    onboarding_status: String(input.onboarding_status || ""),
  });
  if (account === "suspended" || input.status === "suspended") return "suspended";
  if (account === "inactive" || input.status === "inactive") return "inactive";
  if (account === "approved" && input.is_approved === true && input.is_active !== true) return "inactive";
  if (account === "approved" && input.is_approved === true && input.is_active === true) {
    return input.jobEligibility === "Ready" ? "active_ready" : "active_not_ready";
  }
  if (account === "pending") return "pending_approval";
  return "incomplete";
}

export function lifecycleLabel(category: DriverLifecycleCategory): string {
  return DRIVER_LIFECYCLE_LABELS[category];
}

export function isDefaultWorkQueueLifecycle(category: DriverLifecycleCategory): boolean {
  return category === "active_not_ready" || category === "pending_approval";
}

export function accountStatusFromLifecycle(category: DriverLifecycleCategory): DriverAccountStatus {
  if (category === "active_ready" || category === "active_not_ready") return "approved";
  if (category === "pending_approval") return "pending";
  if (category === "suspended") return "suspended";
  if (category === "inactive") return "inactive";
  return "incomplete";
}

export function operationalBlockerCount(reasons: string[] | undefined): number {
  return (reasons || []).filter((reason) => {
    const text = reason.toLowerCase();
    if (text.includes("official driving licence")) return false;
    if (text.includes("assessment")) return false;
    if (text.includes("currently not required")) return false;
    if (text.includes("remains in the audit")) return false;
    if (text.includes("administrator review is required")) return false;
    if (text.includes("account is not approved")) return false;
    if (text.includes("profile is incomplete")) return false;
    if (text.includes("internal onboarding")) return false;
    return true;
  }).length;
}

function isInternalFollowUpReason(reason: string) {
  const text = reason.toLowerCase();
  return (
    text.includes("assessment") ||
    text.includes("official driving licence") ||
    text.includes("currently not required") ||
    text.includes("audit trail") ||
    text.includes("profile is incomplete") ||
    text.includes("internal onboarding")
  );
}

export function needsAttentionReasons(input: {
  restrictionReasons?: string[];
  remainingOfficialItems?: number;
  internalRemediationOpen?: boolean;
  remainingAdminItems?: number;
  remainingDriverItems?: number;
  remainingPhotoItems?: number;
  actionOwner?: AttentionActionOwner;
}): string[] {
  const reasons: string[] = [];
  for (const reason of input.restrictionReasons || []) {
    if (isInternalFollowUpReason(reason)) continue;
    reasons.push(reason);
  }
  if ((input.remainingAdminItems || 0) > 0) reasons.push("Administrator review is still required.");
  if ((input.remainingDriverItems || 0) > 0) reasons.push("Driver action is still required.");
  if ((input.remainingPhotoItems || 0) > 0) reasons.push("Photograph review or upload is still required.");
  if (input.actionOwner === "No Action Required") return [];
  return [...new Set(reasons)];
}

export function attentionActionOwner(input: {
  lifecycleCategory: DriverLifecycleCategory;
  needsAdminIntervention?: boolean;
  needsDriverUpload?: boolean;
  needsPhotoUpload?: boolean;
  pendingReview?: boolean;
  remainingAdminItems?: number;
  remainingDriverItems?: number;
  remainingPhotoItems?: number;
  remainingOfficialItems?: number;
  internalRemediationOpen?: boolean;
  jobEligibility?: string | null;
}): AttentionActionOwner {
  if (!isDefaultWorkQueueLifecycle(input.lifecycleCategory) && input.lifecycleCategory !== "active_ready") {
    return "No Action Required";
  }
  const admin =
    input.needsAdminIntervention === true ||
    input.pendingReview === true ||
    (input.remainingAdminItems || 0) > 0 ||
    ((input.remainingPhotoItems || 0) > 0 && input.needsPhotoUpload !== true);
  const driver = input.needsDriverUpload === true || input.needsPhotoUpload === true || (input.remainingDriverItems || 0) > 0;
  if (admin && driver) return "Both";
  if (admin) return "Admin Action Required";
  if (driver) return "Driver Action Required";
  if (
    (input.remainingOfficialItems || 0) > 0 ||
    input.internalRemediationOpen === true ||
    input.lifecycleCategory === "active_ready"
  ) {
    return input.lifecycleCategory === "active_ready" && (input.remainingOfficialItems || 0) === 0 && input.internalRemediationOpen !== true
      ? "No Action Required"
      : "Internal Follow-up";
  }
  if (input.jobEligibility === "Ready") return "No Action Required";
  return "Internal Follow-up";
}

export function isDailyAdminDecision(input: {
  lifecycleCategory: DriverLifecycleCategory;
  actionOwner: AttentionActionOwner;
}): boolean {
  if (!isDefaultWorkQueueLifecycle(input.lifecycleCategory)) return false;
  return input.actionOwner === "Admin Action Required" || input.actionOwner === "Both";
}
