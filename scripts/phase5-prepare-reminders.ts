import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createAdminClient } from "../lib/supabase/admin";
import { buildDocExpiryConfig, DOC_EXPIRY_DAYS, DOC_EXPIRY_TEMPLATES } from "../lib/features/communications/automation-templates";

function loadEnv() {
  const text = readFileSync(resolve(process.cwd(), ".env.local"), "utf8");
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const index = trimmed.indexOf("=");
    const key = trimmed.slice(0, index);
    const value = trimmed.slice(index + 1).trim().replace(/^['"]|['"]$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

async function main() {
  loadEnv();
  const execute = process.argv.includes("--execute");
  const supabase = createAdminClient();
  if (!supabase) throw new Error("Supabase is not configured");

  const { data, error } = await supabase
    .from("notification_automation_rules")
    .select("id, enabled, config, rule_key")
    .eq("rule_key", "doc_expiry_reminders");
  if (error) throw new Error(error.message);

  const before = (data || []).map((row) => ({
    enabled: row.enabled === true,
    days_before: Array.isArray((row.config as { days_before?: number[] })?.days_before)
      ? (row.config as { days_before: number[] }).days_before
      : [],
  }));

  if (execute) {
    const config = buildDocExpiryConfig();
    for (const row of data || []) {
      const { error: updateError } = await supabase
        .from("notification_automation_rules")
        .update({
          config,
          enabled: false,
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id);
      if (updateError) throw new Error(updateError.message);
    }
  }

  const { data: afterRows, error: afterError } = await supabase
    .from("notification_automation_rules")
    .select("enabled, config")
    .eq("rule_key", "doc_expiry_reminders");
  if (afterError) throw new Error(afterError.message);

  console.log(
    JSON.stringify(
      {
        execute,
        templates: DOC_EXPIRY_TEMPLATES.map((item) => ({
          days_before: item.days_before,
          restrictsBeforeExpiry: /cannot receive new jobs/i.test(item.body) && item.days_before > 0,
        })),
        expectedDays: [...DOC_EXPIRY_DAYS],
        before,
        after: (afterRows || []).map((row) => ({
          enabled: row.enabled === true,
          days_before: Array.isArray((row.config as { days_before?: number[] })?.days_before)
            ? (row.config as { days_before: number[] }).days_before
            : [],
        })),
        sent: 0,
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
