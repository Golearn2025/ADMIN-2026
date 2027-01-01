import type { ComplianceStatusLabel } from "@/lib/eligibility/unified-decision";

export const LEGAL_REVIEW_CODES = new Set([
  "mot_result_unknown",
  "mot_needs_date_check",
  "mot_needs_rule_review",
  "authority_needs_check",
  "insurance_hire_and_reward_unconfirmed",
  "driving_licence_not_approved",
  "pco_licence_not_approved",
  "phv_licence_not_approved",
  "insurance_certificate_not_approved",
  "mot_certificate_not_approved",
  "v5c_logbook_not_approved",
]);

export function isLegalReviewReason(code: string) {
  const value = code.toLowerCase();
  if (LEGAL_REVIEW_CODES.has(value)) return true;
  return value.endsWith("_pending") || value.includes("classification") || value.includes("needs_review");
}

export function isInvalidLegalFailure(reasons: Array<{ code: string; scope: string; legal: boolean }>) {
  return reasons.some((reason) => {
    if (reason.scope === "activation" || reason.scope === "audit") return false;
    return (
      reason.code.endsWith("_missing") ||
      reason.code.endsWith("_expired") ||
      reason.code.endsWith("_wrong_document") ||
      reason.code === "mot_overdue" ||
      reason.code === "mot_failed" ||
      reason.code === "authority_mismatch" ||
      reason.code === "no_vehicle" ||
      reason.code === "identity_unsatisfied" ||
      reason.code === "vehicle_year_policy" ||
      (reason.legal && reason.code.endsWith("_not_currently_compliant"))
    );
  });
}

export function decideLegalComplianceStatus(input: {
  currentlyCompliant: boolean;
  pendingReview: boolean;
  invalidFailure?: boolean;
}): ComplianceStatusLabel {
  if (input.currentlyCompliant && !input.pendingReview) return "Compliant";
  if (input.invalidFailure) return "Non-Compliant";
  if (input.pendingReview) return "Needs Review";
  return "Non-Compliant";
}

export function commercialStandardsReady(input: {
  photographsReady: boolean;
  profilePhotoApproved: boolean;
}) {
  return input.photographsReady && input.profilePhotoApproved;
}

export function motReviewStatusLabel(input: {
  exempt?: boolean;
  fileUrl?: string | null;
  classificationMismatch?: boolean;
  status?: string | null;
  testResultConfirmed?: boolean;
  testResult?: string | null;
}): string | null {
  if (!input.fileUrl && input.fileUrl !== undefined) return "Missing";
  if (input.exempt) return "Exempt";
  if (input.classificationMismatch) return "Wrong Document";
  if (input.status === "expired") return "Expired";
  const result = String(input.testResult || "").trim().toUpperCase();
  const passConfirmed = input.testResultConfirmed === true && (result === "PASS" || result === "PASSED");
  if (result === "FAIL" || result === "FAILED") return "Failed";
  if (!passConfirmed) return "Needs Review";
  if (input.status === "approved") return "Valid";
  return "Needs Review";
}
