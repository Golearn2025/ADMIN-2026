import assert from "node:assert/strict";
import test from "node:test";
import { authorityOptionsFor, canonicalAuthority, checkAuthority, searchAuthorities } from "@/lib/document-intelligence/authority-catalogue";
import { applyClassificationDecision, buildClassificationDecision, canMoveToSlot, CLASSIFICATION_KEY, readClassificationDecision, reviewClassification } from "@/lib/document-intelligence/classification-review";
import { compareFieldLayers } from "@/lib/document-intelligence/comparison";
import { REQUIRED_VEHICLE_PHOTO_SLOTS } from "@/lib/document-intelligence/photo-slots";
import { applyReconciliation, recordReviewedEvidence, REVIEWED_KEY } from "@/lib/document-intelligence/reconciliation";
import type { StructuredFields } from "@/lib/document-intelligence/types";
import { fallbackComplianceRecord, keyInformation } from "@/lib/features/documents/document-display";
import { compareVrm, compareVrmList, looksPersonalisedVrm, normaliseVrm, proposeVrmCorrection, vrmAuditEntry, vrmFormat } from "@/lib/vehicles/vrm";
import { buildDossier, DOSSIER_DRIVER_DOCUMENTS, DOSSIER_VEHICLE_DOCUMENTS, photoStatus } from "./dossier";
import type { DriverFleetStatus } from "./fleet-driver-status";
import { approvalBlockers, buildDriverReview, nextReviewIssue, parseSqlEligibility, type ReviewDocument } from "./review-engine";
import { attachReview } from "./review-payload";
import { applySqlDecision } from "./sql-overlay";
import { compareGroupedQueueRows, nextQueueDriver, reviewIssueHref } from "./work-queue";

const today = "2027-01-01";
const PLATE = "R222OBX"; // synthetic prefix-style mark
const vehicles = [{ id: "v1", plate: PLATE, year: 2026 }];

const FIELDS: Record<string, StructuredFields> = {
  driving_licence: { licence_number: "TESTX901010AB9CD", expiry_date: "2030-01-01", issuing_authority: "DVLA" },
  pco_licence: { licence_number: "100200", expiry_date: "2029-01-01", issuing_authority: "TfL" },
  phv_licence: { licence_number: "300400", expiry_date: "2027-12-01", issuing_authority: "TfL", vehicle_registration: PLATE },
  insurance_certificate: { expiry_date: "2027-12-01", hire_and_reward: "yes", covered_vehicle_registrations: PLATE },
  mot_certificate: { expiry_date: "2027-12-01", test_date: "2026-12-01", test_result: "PASS", vehicle_registration: PLATE },
  v5c_logbook: { vehicle_registration: PLATE },
};

function doc(documentType: string, vehicleId: string | null = null, extra: Partial<ReviewDocument> = {}): ReviewDocument {
  const fields = { ...(FIELDS[documentType] || {}) };
  return { documentId: `${vehicleId || "d"}-${documentType}`, documentType, vehicleId, status: "approved", fileUrl: `https://files.test/${documentType}.pdf`, declared: fields, ocr: { ...fields }, confirmed: { ...fields }, official: {}, ...extra };
}

function fullSet(vehicleId = "v1") {
  return [
    ...DOSSIER_DRIVER_DOCUMENTS.map((type) => doc(type)),
    doc("profile_photo"),
    ...[...DOSSIER_VEHICLE_DOCUMENTS, ...REQUIRED_VEHICLE_PHOTO_SLOTS].map((type) => doc(type, vehicleId)),
  ];
}

function sql(extra: Record<string, unknown> = {}) {
  return parseSqlEligibility({ vehicle_id: "v1", account_status: "Approved / Active", compliance_status: "Compliant", job_eligibility: "Ready", currently_compliant: true, pending_review: false, commercial_standards_ready: true, driver_authority: "TfL", vehicle_authority: "TfL", mot_exempt: false, reasons: [], ...extra });
}
const restricted = (code: string) => sql({ compliance_status: "Needs Review", job_eligibility: "Restricted", currently_compliant: false, pending_review: true, reasons: [{ code, severity: "block", message: code }] });
const replace = (docs: ReviewDocument[], next: ReviewDocument) => docs.map((item) => (item.documentType === next.documentType ? next : item));
const field = (type: string, key: string, layers: { declared?: string; extracted?: string; confirmed?: string }, context = {}) => {
  const pick = (value?: string) => (value ? { [key]: value } : {});
  const compared = compareFieldLayers({ documentType: type, declared: pick(layers.declared), extracted: pick(layers.extracted), confirmed: pick(layers.confirmed), official: {} }).find((item) => item.key === key)!;
  return applyReconciliation(compared, { documentType: type, ...context });
};

test("standard dossier has 16 slots in four categories", () => {
  const dossier = buildDossier({ documents: fullSet(), vehicles, today });
  assert.equal(dossier.totals.total, 16);
  assert.deepEqual(dossier.categories.map((group) => group.counts.total), [5, 4, 5, 2]);
  assert.equal(dossier.totals.approved, 14);
});

test("optional documents that are missing are not counted as missing", () => {
  const { totals } = buildDossier({ documents: fullSet(), vehicles, today });
  assert.equal(totals.optionalMissing, 2);
  assert.equal(totals.missing, 0);
  assert.equal(totals.complete, totals.applicable);
});

test("MOT exemption is exempt and an irrelevant file in the slot does not block", () => {
  const docs = replace(fullSet(), doc("mot_certificate", "v1", { ocr: { _classified_as: "v5c_logbook", _classification_mismatch: "true", _extraction_status: "WRONG_DOCUMENT" } }));
  const built = buildDriverReview({ documents: docs, vehicles, today, eligibility: sql({ mot_exempt: true }) });
  assert.equal(built.dossier.totals.exempt, 1);
  assert.equal(built.documents.find((item) => item.document.documentType === "mot_certificate")!.classification!.state, "exempt_irrelevant");
  assert.equal(built.review.blockers.length + built.review.quality.length, 0);
  const without = buildDossier({ documents: fullSet().filter((item) => item.documentType !== "mot_certificate"), vehicles: [{ id: "v1", motExempt: true }], today });
  assert.equal(without.totals.missing, 0);
});

test("multiple vehicles count personal documents once and give each vehicle its own progress", () => {
  const docs = [...fullSet(), doc("phv_licence", "v2")];
  const dossier = buildDossier({ documents: docs, vehicles: [...vehicles, { id: "v2", plate: "AB12CDE" }], today });
  assert.equal(dossier.totals.total, 25);
  assert.equal(dossier.slots.filter((slot) => slot.documentType === "profile_photo").length, 1);
  assert.deepEqual(dossier.vehicles.map((group) => group.counts.complete), [8, 1]);
});

test("replaced historical documents are not double counted and extra documents are included", () => {
  const old = doc("pco_licence", null, { documentId: "old", status: "rejected", createdAt: "2025-01-01" });
  const dossier = buildDossier({ documents: [old, ...replace(fullSet(), doc("pco_licence", null, { replacesDocumentId: "old" })), doc("custom_permit")], vehicles, today });
  assert.equal(dossier.historicalIgnored, 1);
  assert.equal(dossier.totals.rejected, 0);
  assert.equal(dossier.totals.total, 17);
});

test("authority catalogue accepts known authorities and rejects fragments", () => {
  for (const name of ["TfL", "Hertsmere", "Castle Point", "Surrey Heath", "Reigate and Banstead"]) assert.equal(canonicalAuthority(name, "pco_licence"), name);
  assert.equal(canonicalAuthority("Transport for London", "pco_licence"), "TfL");
  for (const bad of ["Please note the following important", "licensee with the provisions of the Private Hire", "I once visited Hertsmere with my family"]) assert.equal(canonicalAuthority(bad, "pco_licence"), null);
  assert.equal(canonicalAuthority("DVLA", "pco_licence"), null);
  assert.equal(canonicalAuthority("TfL", "driving_licence"), null);
  assert.ok(authorityOptionsFor("driving_licence").every((option) => option.value !== "TfL"));
  assert.ok(searchAuthorities("pco_licence", "herts").some((option) => option.value === "Hertsmere"));
});

test("invalid historical authority offers a quick fix and correcting it clears the blocker", () => {
  const bad = "Please note the following important";
  const pco = doc("pco_licence", null, { declared: { ...FIELDS.pco_licence, issuing_authority: bad }, confirmed: { ...FIELDS.pco_licence, issuing_authority: bad } });
  const before = buildDriverReview({ documents: replace(fullSet(), pco), vehicles, today, eligibility: restricted("AUTHORITY_NEEDS_CHECK") });
  assert.equal(before.review.blockers.length, 1);
  const [issue] = before.review.blockers;
  assert.equal(issue.documentType, "pco_licence");
  assert.equal(issue.fieldKey, "issuing_authority");
  assert.equal(issue.value, bad);
  assert.equal(issue.suggestion, "TfL");
  assert.equal(issue.owner, "Admin");
  assert.match(reviewIssueHref("d1", issue), /field=issuing_authority/);
  assert.ok(before.review.groups.includes("Ready after one fix"));
  assert.equal(pco.confirmed.issuing_authority, bad);

  const fixed = { ...pco, confirmed: { ...FIELDS.pco_licence } };
  const after = buildDriverReview({ documents: replace(fullSet(), fixed), vehicles, today, eligibility: sql() });
  assert.equal(after.review.blockers.length, 0);
  assert.equal(after.review.quality.length, 0);
  const fields = after.documents.find((item) => item.document.documentType === "pco_licence")!.fields;
  assert.match(keyInformation({ documentType: "pco_licence", fields, issuingAuthority: bad }), /TfL/);
  assert.equal(checkAuthority({ documentType: "pco_licence", saved: bad, ocr: "TfL" }).suggestionSource, "ocr");
});

test("VRM formats and normalisation", () => {
  assert.equal(normaliseVrm(" ab-12 cde "), "AB12CDE");
  assert.equal(vrmFormat("AB12 CDE"), "current");
  assert.equal(vrmFormat(PLATE), "prefix");
  assert.equal(vrmFormat("ABC123D"), "suffix");
  assert.equal(vrmFormat("ABC 1"), "dateless");
  assert.equal(vrmFormat("AZZ 1234"), "northern_ireland");
  assert.equal(vrmFormat("NUMBER"), null);
  assert.equal(looksPersonalisedVrm(PLATE), true);
  assert.equal(compareVrm(PLATE, PLATE).result, "exact_match");
  assert.equal(compareVrm("r222 obx", PLATE).result, "normalised_match");
  assert.equal(compareVrm("NUMBER", PLATE).result, "invalid_format");
  assert.equal(compareVrmList(`AB12CDE, ${PLATE}`, PLATE).result, "exact_match");
});

test("O/0 and I/1 confusions propose one correction that needs confirmation", () => {
  const zero = compareVrm("R2220BX", PLATE);
  assert.equal(zero.result, "probable_ocr_error");
  assert.equal(zero.proposed, PLATE);
  assert.equal(zero.requiresConfirmation, true);
  assert.equal(zero.provesInsuranceCover, false);
  assert.equal(zero.raw, "R2220BX");
  assert.equal(compareVrm("R1II OBX", "R111OBX").proposed, "R111OBX");
  assert.equal(compareVrm("RIIIOBX", "R111OBX").confusions.length, 3);
  assert.equal(compareVrm("R2220BX", PLATE, { otherVehicles: ["R22208X"] }).result, "ambiguous_match");
  assert.equal(proposeVrmCorrection("AB1ZCDE"), "AB12CDE");
  const audit = vrmAuditEntry(zero, { accepted: PLATE, actorId: "a", at: today });
  assert.deepEqual([audit.raw, audit.proposed, audit.source], ["R2220BX", PLATE, "ocr_extracted"]);
});

test("genuine VRM mismatch stays a conflict; a normalised match does not", () => {
  const context = { vehiclePlate: PLATE };
  assert.equal(field("v5c_logbook", "vehicle_registration", { declared: PLATE, extracted: "R222 OBX" }, context).conflict, false);
  const mismatch = field("v5c_logbook", "vehicle_registration", { declared: "AB12CDE", confirmed: "AB12CDE" }, context);
  assert.equal(mismatch.reconciliation!.state, "conflict");
  assert.equal(mismatch.reconciliation!.authoritative, PLATE);
  const typo = field("insurance_certificate", "covered_vehicle_registrations", { declared: "R2220BX", extracted: "R2220BX" }, context);
  assert.equal(typo.reconciliation!.suggestion, PLATE);
});

test("approved photos are visual only", () => {
  const built = buildDriverReview({ documents: fullSet(), vehicles, today, eligibility: sql() });
  const reviewed = built.documents.find((item) => item.document.documentType === "profile_photo")!;
  const record = fallbackComplianceRecord({ driverId: "d1", documentId: null, documentType: "profile_photo", entityType: "driver_document", status: "approved", fileUrl: "x" });
  attachReview(record, reviewed, built.review);
  assert.equal(record.statusDimensions!.verification, "administrator_confirmed");
  assert.equal(record.statusDimensions!.extraction, "not_applicable");
  assert.equal(record.statusDimensions!.listDataCheck, "Approved");
  assert.deepEqual([photoStatus(null, null), photoStatus("uploaded", "x"), photoStatus("pending", "x"), photoStatus("rejected", "x")], ["Missing", "Uploaded", "Pending Visual Review", "Rejected"]);
});

test("a confirmed field resolves historical differences until new evidence arrives", () => {
  const layers = { declared: "2028-01-01", extracted: "2027-06-01", confirmed: "2028-01-01" };
  assert.equal(field("pco_licence", "expiry_date", { declared: layers.declared, extracted: layers.extracted }).reconciliation!.state, "conflict");
  const legacy = field("pco_licence", "expiry_date", layers, { confirmedAt: "2026-12-01", extractedAt: "2026-12-20" });
  assert.equal(legacy.reconciliation!.state, "resolved");
  assert.equal(legacy.conflict, false);
  const meta = { [REVIEWED_KEY]: JSON.stringify(recordReviewedEvidence({}, ["expiry_date"], { ocr: { expiry_date: "2027-06-01" }, declared: { expiry_date: "2028-01-01" } }, today)) };
  assert.equal(field("pco_licence", "expiry_date", layers, { confirmedMeta: meta }).reconciliation!.state, "resolved");
  assert.equal(field("pco_licence", "expiry_date", { ...layers, extracted: "2027-09-09" }, { confirmedMeta: meta }).reconciliation!.kind, "new_evidence");
  const cross = field("proof_of_identity", "date_of_birth", { confirmed: "1990-01-01" }, { references: { date_of_birth: { value: "1991-01-01", source: "the driving licence" } } });
  assert.equal(cross.reconciliation!.kind, "cross_document");
});

test("classification decisions persist for the same file and reset for a new one", () => {
  const ocr = { _classified_as: "v5c_logbook", _classification_mismatch: "true", _extraction_status: "WRONG_DOCUMENT" };
  const base = { slot: "mot_certificate", fileUrl: "https://files.test/a.pdf", ocr };
  assert.equal(reviewClassification({ ...base, confirmed: {} }).state, "needs_review");
  const decision = buildClassificationDecision({ ...base, action: "confirm", actorId: "a", at: today });
  const confirmed = { [CLASSIFICATION_KEY]: JSON.stringify(decision) };
  assert.equal(reviewClassification({ ...base, confirmed }).state, "confirmed");
  const projected = applyClassificationDecision(ocr, readClassificationDecision(confirmed, base.fileUrl, base.slot));
  assert.equal(projected._classified_as, "mot_certificate");
  assert.equal(projected._ocr_classified_as, "v5c_logbook");
  assert.equal(reviewClassification({ ...base, fileUrl: "https://files.test/b.pdf", confirmed }).state, "needs_review");
  assert.equal(canMoveToSlot({ from: "mot_certificate", to: "v5c_logbook", target: { file_url: "x", status: "approved" } }).ok, false);
  assert.equal(canMoveToSlot({ from: "mot_certificate", to: "v5c_logbook", target: null }).ok, true);
});

test("SQL decision overrides a contradictory TypeScript calculation", () => {
  const built = buildDriverReview({ documents: fullSet(), vehicles, today, eligibility: sql({ mot_exempt: true }) });
  const row = { driverId: "d1", complianceStatus: "Needs Review", jobEligibility: "Restricted", restrictionReasons: ["x"], restrictionReasonCodes: ["MOT_RESULT_UNKNOWN"], remainingOperationalBlockers: 1 } as unknown as DriverFleetStatus;
  const next = applySqlDecision(row, built.review, built.dossier.totals, built);
  assert.equal(next.jobEligibility, "Ready");
  assert.equal(next.complianceStatus, "Compliant");
  assert.equal(next.remainingOperationalBlockers, 0);
  assert.equal(next.motExempt, true);
  assert.equal(next.dossierSummary!.documents_total_positions, 16);
});

test("confirm and approve in one step requires passing checks", () => {
  const fields = [field("insurance_certificate", "hire_and_reward", { declared: "yes" })];
  assert.deepEqual(approvalBlockers({ documentType: "insurance_certificate", fields, draft: {}, today }), []);
  assert.equal(approvalBlockers({ documentType: "insurance_certificate", fields, draft: { hire_and_reward: "no" }, today }).length, 1);
});

test("work queue puts admin-solvable drivers first and moves to the next issue", () => {
  const admin = buildDriverReview({ documents: fullSet(), vehicles, today, eligibility: restricted("MOT_RESULT_UNKNOWN") }).review;
  const driver = buildDriverReview({ documents: fullSet(), vehicles, today, eligibility: restricted("INSURANCE_EXPIRED") }).review;
  const rows = [
    { driverId: "driver", lifecycleCategory: "active_not_ready", blockers: driver.blockers, qualityIssues: [], workQueueGroups: driver.groups },
    { driverId: "admin", lifecycleCategory: "active_not_ready", blockers: admin.blockers, qualityIssues: [], workQueueGroups: admin.groups },
  ].sort(compareGroupedQueueRows);
  assert.equal(rows[0].driverId, "admin");
  assert.equal(nextQueueDriver(rows, "admin"), "driver");
  assert.ok(driver.groups.includes("Expired Documents"));
  assert.equal(nextReviewIssue(admin, { documentType: "pco_licence" })!.documentType, "mot_certificate");
  assert.equal(nextReviewIssue(admin, { documentType: "mot_certificate", vehicleId: "v1" }), null);
});
