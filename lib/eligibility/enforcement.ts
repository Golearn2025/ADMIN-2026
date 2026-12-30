/** Production job restrictions stay off until the owner approves enforcement. */
export function isEligibilityEnforcementEnabled() {
  return process.env.ELIGIBILITY_ENFORCEMENT === "true";
}
