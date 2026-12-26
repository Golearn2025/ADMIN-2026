/**
 * Dry-run only. Reads current documents and proposes GREEN/AMBER/RED.
 * Does not approve, suspend, rescan or write production data.
 */
import { createClient } from "@supabase/supabase-js";

type Row = Record<string, unknown>;

function requiredEnv(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

async function main() {
  const url = requiredEnv("NEXT_PUBLIC_SUPABASE_URL");
  const key = requiredEnv("SUPABASE_SERVICE_ROLE_KEY");
  if (url.includes("supabase.co") && process.env.ALLOW_PRODUCTION_DRY_RUN !== "1") {
    throw new Error("Refusing production dry-run unless ALLOW_PRODUCTION_DRY_RUN=1. Use local Class A.");
  }

  const db = createClient(url, key, { auth: { persistSession: false } });
  const { data: drivers, error } = await db
    .from("admin_drivers_list_v4")
    .select("id, status, is_approved, is_active, compliance_status, can_receive_jobs");
  if (error) throw error;

  const summary = { green: 0, amber: 0, red: 0, drivers: (drivers || []).length };
  const classifications: Array<{ driverId: string; band: string; reasons: string[] }> = [];

  for (const driver of (drivers || []) as Row[]) {
    const reasons: string[] = [];
    if (driver.compliance_status === "expired") reasons.push("EXPIRED_REQUIRED_DOCUMENTS");
    if (driver.compliance_status === "missing") reasons.push("MISSING_REQUIRED_DOCUMENTS");
    if (driver.compliance_status === "no_vehicle") reasons.push("NO_ACTIVE_VEHICLE");
    if (driver.can_receive_jobs !== true) reasons.push("NOT_CURRENTLY_ELIGIBLE");
    const band = reasons.some((code) => code.startsWith("EXPIRED") || code === "NO_ACTIVE_VEHICLE")
      ? "RED"
      : reasons.length
        ? "AMBER"
        : "GREEN";
    if (band === "GREEN") summary.green += 1;
    else if (band === "AMBER") summary.amber += 1;
    else summary.red += 1;
    classifications.push({ driverId: String(driver.id), band, reasons });
  }

  console.log(JSON.stringify({ dryRun: true, summary, classifications }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
