import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { getOrgOcrExtractionReport, scanOrgDocumentsOcr } from "../lib/document-intelligence/service";

const ROOT = process.cwd();

function loadEnv(filePath: string) {
  const text = fs.readFileSync(filePath, "utf8");
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

async function main() {
  loadEnv(path.join(ROOT, ".env.local"));

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("missing supabase env");
    process.exit(1);
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: staff, error: staffError } = await supabase
    .from("organization_members")
    .select("user_id, organization_id, role")
    .in("role", ["root", "owner", "admin"])
    .limit(1)
    .maybeSingle();

  if (staffError || !staff?.user_id || !staff.organization_id) {
    console.error("staff lookup failed");
    process.exit(1);
  }

  const summary = await scanOrgDocumentsOcr(supabase, {
    organizationId: staff.organization_id,
    actorId: staff.user_id,
  });
  const report = await getOrgOcrExtractionReport(supabase, staff.organization_id);

  console.log(
    JSON.stringify({
      drivers: summary.drivers,
      scanned: summary.scanned,
      failed: summary.failed,
      documents: report.totals.documents,
      extracted: report.totals.extracted,
      confirmed: report.totals.confirmed,
      needsReview: report.totals.needsReview,
      mismatches: report.totals.mismatches,
    })
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "scan failed");
  process.exit(1);
});
