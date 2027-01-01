import { createAdminClient } from "@/lib/supabase/admin";
import { parseSqlEligibility, type SqlEligibility } from "./review-engine";

/** The SQL engine refuses staff sessions, so it is always read with the service client. */
export async function loadSqlEligibility(driverId: string, vehicleId: string | null = null): Promise<SqlEligibility | null> {
  const admin = createAdminClient();
  if (!admin) return null;
  try {
    const { data, error } = await admin.rpc("driver_job_eligibility", { p_driver_id: driverId, p_vehicle_id: vehicleId, p_leg_id: null });
    if (error) {
      console.error("[sql-eligibility]", error.message);
      return null;
    }
    return parseSqlEligibility(data as Record<string, unknown>);
  } catch (error) {
    console.error("[sql-eligibility]", error instanceof Error ? error.message : error);
    return null;
  }
}
