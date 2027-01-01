import type { DriverAccountStatus } from "@/lib/features/drivers/account-status";

export type AccountStatusLabel =
  | "Incomplete"
  | "Pending Review"
  | "Approved / Active"
  | "Suspended"
  | "Inactive";

export type ComplianceStatusLabel = "Compliant" | "Needs Review" | "Non-Compliant";

export type JobEligibilityLabel = "Ready" | "Restricted" | "Not Eligible";

export type UnifiedEligibilityInput = {
  accountStatus: DriverAccountStatus;
  isActive: boolean;
  isApproved: boolean;
  currentlyCompliant: boolean;
  activationReady: boolean;
  pendingReview: boolean;
  invalidFailure?: boolean;
  restrictionReasons: string[];
  photographsReady?: boolean;
};

export type UnifiedEligibilityDecision = {
  accountStatus: AccountStatusLabel;
  complianceStatus: ComplianceStatusLabel;
  jobEligibility: JobEligibilityLabel;
  activationReady: boolean;
  currentlyCompliant: boolean;
  reasons: string[];
};

export function accountStatusLabelFromDriver(input: {
  accountStatus: DriverAccountStatus;
  isActive: boolean;
  isApproved: boolean;
}): AccountStatusLabel {
  if (input.accountStatus === "suspended") return "Suspended";
  if (input.accountStatus === "inactive") return "Inactive";
  if (input.accountStatus === "pending") return "Pending Review";
  if (input.accountStatus === "approved" && input.isApproved && input.isActive) return "Approved / Active";
  if (input.accountStatus === "approved" && input.isApproved && !input.isActive) return "Inactive";
  return "Incomplete";
}

export function decideUnifiedEligibility(input: UnifiedEligibilityInput): UnifiedEligibilityDecision {
  const accountStatus = accountStatusLabelFromDriver(input);
  const accountReady = accountStatus === "Approved / Active";
  const reasons = [...input.restrictionReasons];

  let complianceStatus: ComplianceStatusLabel = "Non-Compliant";
  if (input.currentlyCompliant && !input.pendingReview) complianceStatus = "Compliant";
  else if (input.invalidFailure) complianceStatus = "Non-Compliant";
  else if (input.pendingReview) complianceStatus = "Needs Review";

  let jobEligibility: JobEligibilityLabel = "Not Eligible";
  if (!accountReady) {
    jobEligibility = "Not Eligible";
    if (!reasons.length) reasons.push(`Account status is ${accountStatus}.`);
  } else if (input.currentlyCompliant && input.photographsReady !== false && !input.pendingReview) {
    jobEligibility = "Ready";
  } else {
    jobEligibility = "Restricted";
  }

  return {
    accountStatus,
    complianceStatus,
    jobEligibility,
    activationReady: input.activationReady && accountReady,
    currentlyCompliant: input.currentlyCompliant,
    reasons: [...new Set(reasons)],
  };
}

export function jobEligibilityAllowsJobs(label: JobEligibilityLabel | undefined, liveCanReceiveJobs: boolean): boolean {
  if (label) return label === "Ready";
  return liveCanReceiveJobs;
}
