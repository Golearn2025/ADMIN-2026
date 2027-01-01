export function resolveAcceptingDriverId(input: {
  authDriverId?: string | null;
  requestedDriverId?: string | null;
  jwtRole?: string | null;
}): { driverId: string | null; error: string | null } {
  const role = String(input.jwtRole || "").toLowerCase();
  if (input.authDriverId) {
    if (input.requestedDriverId && input.requestedDriverId !== input.authDriverId) {
      return { driverId: null, error: "Driver identity does not match the authenticated account" };
    }
    return { driverId: input.authDriverId, error: null };
  }
  if ((role === "service_role" || role === "postgres") && input.requestedDriverId) {
    return { driverId: input.requestedDriverId, error: null };
  }
  return { driverId: null, error: "Authenticated driver identity is required" };
}

export function driverCanQueryEligibility(input: {
  jwtRole?: string | null;
  authDriverId?: string | null;
  requestedDriverId: string;
}): boolean {
  const role = String(input.jwtRole || "").toLowerCase();
  if (role === "service_role" || role === "postgres") return true;
  if (input.authDriverId) return input.authDriverId === input.requestedDriverId;
  return false;
}
