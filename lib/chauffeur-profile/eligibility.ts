/**
 * Actual live drivers.status values verified on 2026-12-21:
 * approved, draft, inactive, pending_approval.
 *
 * Product wording used "pending_review". The database value is pending_approval.
 * Admin UI also recognises suspended even if no live row currently uses it.
 */
export const ELIGIBLE_DRIVER_STATUSES = new Set([
  "draft",
  "pending_approval",
  "pending_review",
  "approved",
]);

export const BLOCKED_DRIVER_STATUSES = new Set(["suspended", "inactive"]);

export function isEligibleDriverStatus(status: string | null | undefined): boolean {
  if (!status) return false;
  if (BLOCKED_DRIVER_STATUSES.has(status)) return false;
  return ELIGIBLE_DRIVER_STATUSES.has(status);
}
