import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { resolveMotOperatorDue } from "./mot-due";
import { formatMotOperatorDeadline, motOperatorDeadlineReason, motRequiredAction } from "./mot-display";
import { compactFleetApiPayload, filterWorkQueueRows } from "./fleet-payload";
import type { DriverFleetStatus } from "./fleet-driver-status";
import {
  documentAutoApprovalEnabled,
  documentOcrEnabled,
  pipelineFlagSnapshot,
} from "@/lib/document-intelligence/document-pipeline-flags";
import { shouldEnqueueOcrForUpload, emptyAccountMustNotOcr } from "@/lib/document-intelligence/ocr-upload-trigger";
import { canRetryOcrJob, isStaleOcrJob, ocrRetryBackoffMs } from "@/lib/document-intelligence/ocr/ocr-job-recovery";

test("OCR stays independent from auto-approval flags", () => {
  const previousOcr = process.env.ENABLE_DOCUMENT_OCR;
  const previousApproval = process.env.ENABLE_DOCUMENT_AUTO_APPROVAL;
  const previousLegacy = process.env.ENABLE_AUTO_REVIEW;
  delete process.env.ENABLE_DOCUMENT_OCR;
  delete process.env.ENABLE_DOCUMENT_AUTO_APPROVAL;
  process.env.ENABLE_AUTO_REVIEW = "1";
  try {
    assert.equal(documentOcrEnabled(), true);
    assert.equal(documentAutoApprovalEnabled(), false);
    const snapshot = pipelineFlagSnapshot();
    assert.equal(snapshot.ENABLE_DOCUMENT_AUTO_APPROVAL, false);
    assert.equal(snapshot.ELIGIBILITY_ENFORCEMENT, true);
  } finally {
    if (previousOcr == null) delete process.env.ENABLE_DOCUMENT_OCR;
    else process.env.ENABLE_DOCUMENT_OCR = previousOcr;
    if (previousApproval == null) delete process.env.ENABLE_DOCUMENT_AUTO_APPROVAL;
    else process.env.ENABLE_DOCUMENT_AUTO_APPROVAL = previousApproval;
    if (previousLegacy == null) delete process.env.ENABLE_AUTO_REVIEW;
    else process.env.ENABLE_AUTO_REVIEW = previousLegacy;
  }
});

test("empty accounts and photographs do not enqueue OCR", () => {
  assert.equal(emptyAccountMustNotOcr(0), true);
  assert.equal(shouldEnqueueOcrForUpload({ fileUrl: "https://example.test/doc.pdf", documentType: "profile_photo" }), false);
  assert.equal(shouldEnqueueOcrForUpload({ fileUrl: "https://example.test/doc.pdf", documentType: "driving_licence" }), true);
});

test("unknown MOT operator deadline is not replaced with certificate expiry", () => {
  const result = resolveMotOperatorDue({
    driverAuthority: "TfL",
    vehicleAuthority: "TfL",
    testDate: "2026-02-23",
    certificateExpiry: "2027-02-23",
    firstRegistrationDate: "2019-04-01",
    today: "2026-12-31",
  });
  assert.equal(result.rule, "needs_rule_review");
  assert.equal(result.operatorDue, null);
  assert.equal(result.complianceDue, null);
  assert.equal(result.certificateExpiry, "2027-02-23");
  assert.equal(formatMotOperatorDeadline(result), "Pending verification");
  assert.match(motOperatorDeadlineReason(result) || "", /grant date/i);
  assert.equal(motRequiredAction(result), "Review PHV grant date");
});

test("preview route serves stored previews and does not generate on Admin open", () => {
  const route = readFileSync(new URL("../../app/api/admin/documents/preview/route.ts", import.meta.url), "utf8");
  assert.doesNotMatch(route, /ensureStoredPreviews/);
  const instrumentation = readFileSync(new URL("../../instrumentation.ts", import.meta.url), "utf8");
  assert.match(instrumentation, /startDocumentOcrPoller/);
  assert.match(instrumentation, /documentAutoApprovalEnabled/);
  const service = readFileSync(new URL("../document-intelligence/service.ts", import.meta.url), "utf8");
  assert.match(service, /documentAutoApprovalEnabled/);
  const worker = readFileSync(new URL("../document-intelligence/ocr-worker.ts", import.meta.url), "utf8");
  assert.match(worker, /Automatic approval is off/);
  assert.doesNotMatch(worker, /approveDocumentWithAudit/);
});

test("OCR retry route does not approve documents", () => {
  const route = readFileSync(new URL("../../app/api/admin/documents/ocr-retry/route.ts", import.meta.url), "utf8");
  assert.match(route, /scanDocumentOcr/);
  assert.doesNotMatch(route, /approveDocumentWithAudit/);
  assert.match(route, /automatic approval is enabled/);
});

test("stale OCR jobs can be recovered without parallel processing of an active lease", () => {
  const now = Date.parse("2026-12-31T16:00:00.000Z");
  assert.equal(isStaleOcrJob("2026-12-30T14:38:06.000Z", now), true);
  assert.equal(isStaleOcrJob("2026-12-31T15:50:00.000Z", now), false);
  assert.equal(canRetryOcrJob(1), true);
  assert.equal(canRetryOcrJob(3), false);
  assert.ok(ocrRetryBackoffMs(1) < ocrRetryBackoffMs(3));
});

test("work queue compact payload can return the filtered snapshot without a second fleet shape", () => {
  const drivers = Array.from({ length: 3 }, (_, index) =>
    ({
      driverId: `d${index}`,
      driverCode: `VL-0000${index}`,
      restrictionReasons: ["grant date"],
      workQueueBucket: "Admin Review Required",
      remainingAdminItems: 1,
      remainingDriverItems: 0,
      jobEligibility: "Restricted",
      liveCanReceiveJobs: false,
    }) as unknown as DriverFleetStatus
  );
  const payload = compactFleetApiPayload({
    source: "admin-typescript",
    summary: {
      drivers: 3,
      mandatoryPresent: 0,
      currentlyCompliant: 0,
      autoApprovableEligibleDocs: 0,
      photosOnly: 0,
      needsPhotoUpload: 0,
      needsOfficialVerification: 0,
      needsAdminIntervention: 3,
      needsDriverUpload: 0,
      activationReady: 0,
      liveCanReceiveJobs: 0,
      liveAppVehicleEligible: 0,
      liveDriverEligibility: 0,
      canReceiveJobsIfEnforced: 0,
      restrictedLive: 0,
      accountApproved: 0,
      documentsApproved: 0,
      identityReviewed: 0,
      officiallyVerified: 0,
      jobReady: 0,
      jobRestricted: 3,
      jobNotEligible: 0,
      compliant: 0,
      needsReview: 3,
      nonCompliant: 0,
      adminReviewExclusive: 3,
      driverActionExclusive: 0,
      officialVerificationExclusive: 0,
      remainingAdminItems: 3,
      remainingDriverItems: 0,
      remainingPhotoItems: 0,
      remainingOfficialItems: 0,
      systemIssues: 0,
      administratorDecisionRequired: 3,
      driverUploadRequired: 0,
      officialVerificationRequired: 0,
      technicalOcrIssue: 0,
      informationalOnly: 0,
      noActionRequired: 0,
      activeReady: 0,
      activeNotReady: 3,
      pendingApproval: 0,
      incompleteApplication: 0,
      inactive: 0,
      suspended: 0,
      dailyAdminDecisions: 3,
      needsAttention: 0,
    },
    drivers,
    unpaged: true,
  });
  assert.equal(payload.queue?.length, 3);
  assert.equal(filterWorkQueueRows(drivers, { quick: "grant_date" }).length, 3);
});
