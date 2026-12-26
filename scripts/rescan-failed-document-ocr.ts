import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { scanDocumentOcr } from "../lib/document-intelligence/service";
import type { DocumentEntityType } from "../lib/document-intelligence/types";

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
  if (staffError || !staff?.user_id) {
    console.error("staff lookup failed");
    process.exit(1);
  }

  const { data: jobs, error } = await supabase
    .from("document_ocr_jobs")
    .select("driver_id, document_id, entity_type, document_type, status, created_at")
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);

  const latest = new Map<string, NonNullable<typeof jobs>[number]>();
  for (const job of jobs ?? []) {
    latest.set(`${job.entity_type}:${job.document_id}`, job);
  }
  const unique = new Map(
    [...latest.entries()].filter(([, job]) => job.status === "failed" || job.status === "skipped")
  );

  let ok = 0;
  let failed = 0;
  let index = 0;
  for (const job of unique.values()) {
    index += 1;
    console.log(`OCR rescan progress: ${index}/${unique.size}`);
    try {
      await scanDocumentOcr(supabase, {
        driverId: job.driver_id,
        actorId: staff.user_id,
        entityType: job.entity_type as DocumentEntityType,
        documentId: job.document_id,
        documentType: job.document_type,
      });
      ok += 1;
    } catch {
      failed += 1;
    }
  }

  console.log(JSON.stringify({ retried: unique.size, ok, failed }));
  process.exit(failed > 0 && ok === 0 ? 1 : 0);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "rescan failed");
  process.exit(1);
});
