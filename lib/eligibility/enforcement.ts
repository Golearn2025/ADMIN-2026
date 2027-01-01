/**
 * Phase 6F: production job restrictions follow the central engine.
 * Set ELIGIBILITY_ENFORCEMENT=false only as an emergency rollback.
 */
export function isEligibilityEnforcementEnabled() {
  return process.env.ELIGIBILITY_ENFORCEMENT !== "false";
}
