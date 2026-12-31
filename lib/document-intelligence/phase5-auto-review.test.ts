import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ADMIN_WORK_QUEUES } from "./admin-work-queues";
import { DOC_EXPIRY_DAYS, DOC_EXPIRY_TEMPLATES } from "@/lib/features/communications/automation-templates";
import { closeStaleOcrJobsWithoutRescan, productionOcrRecoveryBlocked } from "./ocr/ocr-job-recovery";

test("phase 5 runner uses the matrix and can auto-approve with audit", () => {
  const runner = readFileSync(new URL("./auto-review-runner.ts", import.meta.url), "utf8");
  const approve = readFileSync(new URL("./approve-document.ts", import.meta.url), "utf8");
  assert.match(runner, /evaluateDocumentAutoApproval/);
  assert.match(runner, /approveDocumentWithAudit/);
  assert.match(runner, /Auto-approved:/);
  assert.match(runner, /Automatic approval is disabled/);
  assert.match(runner, /documentAutoApprovalEnabled/);
  assert.match(approve, /document_status_logs/);
  assert.match(approve, /official_verification_unchanged/);
});

test("admin work queues separate auto-approved, photos and OCR limitations", () => {
  assert.deepEqual(
    [...ADMIN_WORK_QUEUES],
    [
      "AUTO_APPROVED",
      "ADMIN_REVIEW",
      "DRIVER_ACTION",
      "OFFICIAL_VERIFICATION",
      "SYSTEM_ISSUES",
      "OPTIONAL_OR_OCR_LIMITATION",
      "PHOTO_APPROVAL",
      "HISTORICAL_CONTRADICTION",
    ]
  );
});

test("document expiry reminders cover 30/15/7/1 and do not restrict before expiry", () => {
  assert.deepEqual([...DOC_EXPIRY_DAYS], [30, 15, 7, 1]);
  const day7 = DOC_EXPIRY_TEMPLATES.find((item) => item.days_before === 7);
  assert.ok(day7);
  assert.match(day7!.body, /does not restrict jobs while the document is still valid/);
  for (const template of DOC_EXPIRY_TEMPLATES) {
    assert.doesNotMatch(template.body, /cannot receive new jobs until/i);
  }
});

test("stale OCR recovery stays blocked on production unless explicitly allowed", async () => {
  const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const previousAllow = process.env.OCR_ALLOW_PRODUCTION_RECOVERY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  delete process.env.OCR_ALLOW_PRODUCTION_RECOVERY;
  try {
    assert.equal(productionOcrRecoveryBlocked("https://example.supabase.co"), true);
    await assert.rejects(
      () => closeStaleOcrJobsWithoutRescan({ from: () => ({}) }),
      /blocked against production/
    );
  } finally {
    if (previousUrl == null) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousAllow == null) delete process.env.OCR_ALLOW_PRODUCTION_RECOVERY;
    else process.env.OCR_ALLOW_PRODUCTION_RECOVERY = previousAllow;
  }
});
