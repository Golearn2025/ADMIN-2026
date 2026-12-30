import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const root = process.cwd();

function read(rel: string) {
  return readFileSync(join(root, rel), "utf8");
}

test("document admin routes require staff organization checks", () => {
  const files = [
    "app/api/admin/documents/route.ts",
    "app/api/admin/documents/upload/route.ts",
    "app/api/admin/documents/bulk-action/route.ts",
    "app/api/admin/documents/cleanup-expired/route.ts",
    "app/api/admin/documents/auto-review/route.ts",
    "app/api/admin/documents/exceptions/route.ts",
    "app/api/admin/documents/exceptions/[id]/route.ts",
    "app/api/admin/documents/exceptions/feedback/route.ts",
    "app/api/admin/documents/exceptions/review/route.ts",
    "app/api/admin/drivers/[id]/replace-document/route.ts",
    "app/api/admin/drivers/documents/driver/[id]/approve/route.ts",
    "app/api/admin/drivers/documents/driver/[id]/reject/route.ts",
    "app/api/admin/drivers/documents/driver/[id]/expiry/route.ts",
    "app/api/admin/drivers/documents/driver/[id]/licence/route.ts",
    "app/api/admin/drivers/documents/vehicle/[id]/approve/route.ts",
    "app/api/admin/drivers/documents/vehicle/[id]/reject/route.ts",
    "app/api/admin/drivers/documents/vehicle/[id]/expiry/route.ts",
    "app/api/admin/drivers/documents/vehicle/[id]/licence/route.ts",
    "app/api/admin/drivers/[id]/document-compliance/route.ts",
    "app/api/admin/drivers/[id]/document-compliance/fields/route.ts",
    "app/api/admin/drivers/[id]/document-compliance/confirm/route.ts",
    "app/api/admin/drivers/[id]/document-compliance/ocr/route.ts",
    "app/api/admin/drivers/[id]/dvla-check/route.ts",
    "app/api/admin/drivers/[id]/tfl-report-fields/route.ts",
    "app/api/admin/drivers/[id]/national-insurance/route.ts",
    "app/api/admin/reports/tfl-weekly/route.ts",
    "app/api/admin/reports/ocr-extraction/route.ts",
    "app/api/admin/reports/document-expiry/route.ts",
  ];

  for (const file of files) {
    const source = read(file);
    assert.match(source, /document-staff/, `${file} must use document staff checks`);
    assert.doesNotMatch(
      source,
      /getUser\(\)[\s\S]{0,180}Unauthorized[\s\S]{0,80}createAdminClient/,
      `${file} must not rely on login-only access before service-role writes`
    );
  }
});

test("review RPCs ignore client actor ids and reject anonymous execute", () => {
  const sql = read("supabase/migrations/20261222120000_class_a_document_rpc_privileges.sql");
  assert.match(sql, /require_document_reviewer/);
  assert.match(sql, /p_actor_id is retained/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.approve_driver_document\(uuid\) FROM PUBLIC, anon/);
  assert.match(sql, /ARRAY\['root'::text, 'owner'::text, 'admin'::text\]/);
  assert.doesNotMatch(sql, /dispatcher/);
});

test("location RLS preserves shared map reads", () => {
  const sql = read("supabase/migrations/20261222122000_class_a_location_rls.sql");
  assert.match(sql, /is_online_map_driver/);
  assert.match(sql, /can_read_driver_location/);
  assert.match(sql, /does NOT use owner-only SELECT/);
  assert.match(sql, /Email remains/);
});

test("document security release stays independent from location and profile privacy", () => {
  const release = read("docs/CLASS_A_DOCUMENT_SECURITY_RELEASE.md");
  assert.match(release, /20261222120000_class_a_document_rpc_privileges\.sql/);
  assert.match(release, /20261222121000_class_a_document_rls_and_views\.sql/);
  assert.match(release, /Do not include in this release/);
  assert.match(release, /20261222122000_class_a_location_rls\.sql/);
  assert.match(release, /20261222123000_class_a_driver_profile_privacy\.sql/);
});

test("profile privacy removes recursive bank policy and public driver reads", () => {
  const sql = read("supabase/migrations/20261222123000_class_a_driver_profile_privacy.sql");
  assert.match(sql, /DROP POLICY IF EXISTS rt_drivers/);
  assert.match(sql, /security_invoker = true/);
  assert.match(sql, /driver_bank_details_select_self/);
  assert.doesNotMatch(sql, /FROM public\.driver_app_profile/);
  assert.match(sql, /REVOKE ALL ON TABLE public\.drivers FROM anon/);
});
