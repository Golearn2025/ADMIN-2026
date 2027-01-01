import type { ComplianceStatusLabel } from "@/lib/eligibility/unified-decision";
import { classifyBlocker } from "@/lib/eligibility/blocker-catalog";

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
  const classified = classifyBlocker(code);
  if (classified.category === "ADMIN_REVIEW") return true;
  if (LEGAL_REVIEW_CODES.has(code.toLowerCase())) return true;
  return classified.category === "LEGAL" && classified.severity === "review";
}

export function isInvalidLegalFailure(reasons: Array<{ code: string; scope: string; legal: boolean }>) {
  return reasons.some((reason) => {
    if (reason.scope === "activation" || reason.scope === "audit") return false;
    const classified = classifyBlocker(reason.code);
    if (classified.category !== "LEGAL") return false;
    return classified.severity === "block";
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

export function hasValidProfilePhotoFile(fileUrl: string | null | undefined): boolean {
  return Boolean(String(fileUrl || "").trim());
}

export function commercialStandardsReady(input: {
  photographsReady: boolean;
  profilePhotoApproved: boolean;
  profilePhotoFileValid?: boolean;
  vehicleYearAccepted?: boolean;
  bookingVehicleAccepted?: boolean;
}) {
  return (
    input.photographsReady &&
    input.profilePhotoApproved &&
    input.profilePhotoFileValid !== false &&
    input.vehicleYearAccepted === true &&
    input.bookingVehicleAccepted !== false
  );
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
