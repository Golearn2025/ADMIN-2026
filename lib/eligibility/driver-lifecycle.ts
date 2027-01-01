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
    return true;
  }).length;
}

export function needsAttentionReasons(input: {
  restrictionReasons?: string[];
  remainingOfficialItems?: number;
  internalRemediationOpen?: boolean;
}): string[] {
  const reasons: string[] = [];
  for (const reason of input.restrictionReasons || []) {
    const text = reason.toLowerCase();
    if (text.includes("profile is incomplete")) reasons.push(reason);
    if (text.includes("assessment")) reasons.push(reason);
    if (text.includes("currently not required") || text.includes("audit trail")) reasons.push(reason);
  }
  if ((input.remainingOfficialItems || 0) > 0) {
    reasons.push("Official driving licence verification is outstanding.");
  }
  if (input.internalRemediationOpen) {
    reasons.push("Internal onboarding information is incomplete and does not by itself block jobs.");
  }
  return [...new Set(reasons)];
}
