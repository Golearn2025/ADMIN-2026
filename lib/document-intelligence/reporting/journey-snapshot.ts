import type { JourneyLicenceSnapshot } from "../types";

/**
 * Architecture contract for later booking-time licence snapshots.
 * This phase does not write booking records or change eligibility.
 */
export function collectJourneySnapshotErrors(snapshot: JourneyLicenceSnapshot): string[] {
  const errors = [...snapshot.missingDataErrors];
  if (!snapshot.driverLicenceNumber) {
    errors.push("Missing Private Hire Driver Licence Number");
  }
  if (!snapshot.vehicleRegistration) {
    errors.push("Missing Vehicle Registration Mark");
  }
  if (!snapshot.vehicleLicenceNumber) {
    errors.push("Missing Private Hire Vehicle Licence Number");
  }
  if (snapshot.operationType === "licensed_subcontract" && !snapshot.operatorLicenceNumber) {
    errors.push("Missing operator licence number for subcontracted journey");
  }
  return [...new Set(errors)];
}
