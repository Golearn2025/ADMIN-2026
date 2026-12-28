import assert from "node:assert/strict";
import test from "node:test";
import { compatibilityProjection, mergeAdminCorrectionFields } from "./admin-correction";
import { compareFieldLayers } from "./comparison";
import { mergeDocumentIdentityFields } from "./document-identity";
import { displayFieldDraft, resolveFieldValue, resolveOperationalFields } from "./field-resolver";
import { formatDocumentIdentityLine } from "./document-identity";
import {
  applyShadowImportToIsolatedStore,
  planImprovedShadowOcrImport,
  rollbackIsolatedStore,
  type IsolatedOcrStore,
} from "./shadow/import-engine";
import type { ShadowDocumentResult, ShadowInventoryRow } from "./shadow/types";
import { pickReportingValue } from "./comparison";

function shadowResult(overrides: Partial<ShadowDocumentResult> = {}): ShadowDocumentResult {
  return {
    documentId: "doc-1",
    driverId: "drv-1",
    vehicleId: null,
    entityType: "driver_document",
    expectedDocumentType: "pco_licence",
    actualDocumentType: "pco_licence",
    issuingAuthority: "TfL",
    insuranceProvider: null,
    template: "pco",
    templateVersion: "3c",
    ocrEngineVersion: "local",
    fileFingerprint: "fp-current",
    mimeType: "application/pdf",
    pageCount: 1,
    pagesProcessed: 1,
    pages: [],
    extractedFields: { licence_number: "PCO-OCR", issuing_authority: "TfL", expiry_date: "2027-01-01" },
    fieldEvidence: {
      licence_number: {
        value: "PCO-OCR",
        normalizedValue: "PCO-OCR",
        sourcePage: 1,
        sourceLabel: "Licence number",
        evidenceText: "PCO-OCR",
        status: "EXTRACTED",
        templateVersion: "3c",
        ocrEngineVersion: "local",
      },
    },
    extractionStatus: "extracted",
    ocrText: null,
    processingDurationMs: 10,
    previousOcrFields: { licence_number: "PCO-OLD" },
    declaredFields: { licence_number: "PCO-DECLARED" },
    confirmedFields: { licence_number: "PCO-CONFIRMED" },
    adminConfirmed: true,
    fieldDiffs: [],
    exceptions: [],
    error: null,
    processedAt: "2026-12-28T00:00:00.000Z",
    ...overrides,
  };
}

function inventoryRow(overrides: Partial<ShadowInventoryRow> = {}): ShadowInventoryRow {
  return {
    documentId: "doc-1",
    driverId: "drv-1",
    vehicleId: null,
    entityType: "driver_document",
    documentType: "pco_licence",
    status: "approved",
    fileUrl: "https://example.test/doc-1.pdf",
    mimeType: "application/pdf",
    adminConfirmed: true,
    declaredFields: { licence_number: "PCO-DECLARED" },
    previousOcrFields: { licence_number: "PCO-OLD" },
    confirmedFields: { licence_number: "PCO-CONFIRMED" },
    ...overrides,
  };
}

test("OCR-only field stays a proposal and is not operational", () => {
  const resolved = resolveFieldValue({
    key: "licence_number",
    extracted: "PCO-OCR",
    officialCurrent: true,
  });
  assert.equal(resolved.operational, null);
  assert.equal(resolved.proposal, "PCO-OCR");
  assert.equal(resolved.operationalSource, null);
  assert.equal(resolved.reviewRequired, true);
});

test("declared-only field is operational but not verified", () => {
  const resolved = resolveFieldValue({
    key: "licence_number",
    declared: "PCO-DECLARED",
    officialCurrent: true,
  });
  assert.equal(resolved.operational, "PCO-DECLARED");
  assert.equal(resolved.operationalSource, "declared");
  assert.equal(resolved.verified, false);
});

test("administrator-confirmed field outranks declared and OCR", () => {
  const resolved = resolveFieldValue({
    key: "licence_number",
    declared: "PCO-DECLARED",
    extracted: "PCO-OCR",
    confirmed: "PCO-CONFIRMED",
    officialCurrent: true,
  });
  assert.equal(resolved.operational, "PCO-CONFIRMED");
  assert.equal(resolved.operationalSource, "admin_confirmed");
  assert.equal(resolved.verified, false);
});

test("current official verification outranks confirmation", () => {
  const resolved = resolveFieldValue({
    key: "licence_number",
    declared: "PCO-DECLARED",
    confirmed: "PCO-CONFIRMED",
    official: "PCO-OFFICIAL",
    officialCurrent: true,
  });
  assert.equal(resolved.operational, "PCO-OFFICIAL");
  assert.equal(resolved.verified, true);
});

test("conflicting declared and OCR values keep declared operational", () => {
  const compared = compareFieldLayers({
    documentType: "pco_licence",
    declared: { licence_number: "PCO-DECLARED" },
    extracted: { licence_number: "PCO-OCR" },
    confirmed: {},
    official: {},
  });
  const number = compared.find((field) => field.key === "licence_number");
  assert.equal(number?.operational, "PCO-DECLARED");
  assert.equal(number?.proposal, "PCO-OCR");
  assert.equal(number?.conflict, true);
  assert.equal(number?.matchStatus, "mismatch");
});

test("conflicting confirmed and OCR values keep confirmation operational", () => {
  const compared = compareFieldLayers({
    documentType: "pco_licence",
    declared: { licence_number: "PCO-DECLARED" },
    extracted: { licence_number: "PCO-OCR" },
    confirmed: { licence_number: "PCO-CONFIRMED" },
    official: {},
  });
  const number = compared.find((field) => field.key === "licence_number");
  assert.equal(number?.operational, "PCO-CONFIRMED");
  assert.equal(number?.extracted, "PCO-OCR");
  assert.equal(number?.conflict, true);
});

test("stale official verification from a previous document version does not override current evidence", () => {
  const compared = compareFieldLayers({
    documentType: "pco_licence",
    declared: { licence_number: "PCO-NEW" },
    extracted: { licence_number: "PCO-OCR" },
    confirmed: { licence_number: "PCO-NEW" },
    official: { licence_number: "PCO-OLD-OFFICIAL" },
    currentDocumentId: "doc-current",
    officialSourceDocumentId: "doc-previous",
  });
  const number = compared.find((field) => field.key === "licence_number");
  assert.equal(number?.staleOfficial, true);
  assert.equal(number?.operational, "PCO-NEW");
  assert.equal(number?.verified, false);
});

test("replaced document ignores stale official verification", () => {
  const resolved = resolveFieldValue({
    key: "expiry_date",
    declared: "2027-06-01",
    official: "2026-01-01",
    officialCurrent: false,
  });
  assert.equal(resolved.staleOfficial, true);
  assert.equal(resolved.operational, "2027-06-01");
});

test("missing field has no operational or proposal value", () => {
  const resolved = resolveFieldValue({
    key: "licence_number",
    officialCurrent: true,
  });
  assert.equal(resolved.missing, true);
  assert.equal(resolved.operational, null);
});

test("legitimate difference does not force review by itself", () => {
  const resolved = resolveFieldValue({
    key: "address",
    declared: "1 High Street",
    extracted: "1 High St",
    confirmed: "1 High Street",
    officialCurrent: true,
    legitimateDifference: true,
  });
  assert.equal(resolved.legitimateDifference, true);
  assert.equal(resolved.reviewRequired, false);
  assert.equal(resolved.operational, "1 High Street");
});

test("legacy column-only correction becomes an administrator confirmation without rewriting declared", () => {
  const merged = mergeAdminCorrectionFields({
    documentType: "pco_licence",
    layers: {
      declared: { licence_number: "PCO-DECLARED", issuing_authority: "TfL", expiry_date: "2027-01-01" },
      extracted: { licence_number: "PCO-OCR" },
      confirmed: {},
      official: {},
    },
    incoming: { licence_number: "PCO-CORRECTED" },
    partial: true,
  });
  assert.equal(merged.declared.licence_number, "PCO-DECLARED");
  assert.equal(merged.extracted.licence_number, "PCO-OCR");
  assert.equal(merged.confirmed.licence_number, "PCO-CORRECTED");
  assert.equal(merged.operational.licence_number, "PCO-CORRECTED");
});

test("unified administrator correction updates the same resolved operational value", () => {
  const merged = mergeAdminCorrectionFields({
    documentType: "pco_licence",
    layers: {
      declared: { licence_number: "PCO-DECLARED", expiry_date: "2027-01-01" },
      extracted: { licence_number: "PCO-OCR", expiry_date: "2027-02-01" },
      confirmed: { licence_number: "PCO-CONFIRMED", expiry_date: "2027-01-01" },
      official: {},
    },
    incoming: {
      licence_number: "PCO-UNIFIED",
      issuing_authority: "TfL",
      expiry_date: "2027-03-01",
    },
  });
  const api = resolveOperationalFields(
    {
      declared: merged.declared,
      extracted: merged.extracted,
      confirmed: merged.confirmed,
      official: merged.official,
    },
    { documentType: "pco_licence" }
  );
  const identity = mergeDocumentIdentityFields(merged.declared, merged.confirmed, merged.extracted, merged.official);
  const compared = compareFieldLayers({
    documentType: "pco_licence",
    declared: merged.declared,
    extracted: merged.extracted,
    confirmed: merged.confirmed,
    official: merged.official,
  });
  assert.equal(api.licence_number, "PCO-UNIFIED");
  assert.equal(identity.licence_number, "PCO-UNIFIED");
  assert.equal(compared.find((field) => field.key === "licence_number")?.operational, "PCO-UNIFIED");
  assert.equal(compared.find((field) => field.key === "expiry_date")?.operational, "2027-03-01");
  assert.equal(merged.declared.licence_number, "PCO-DECLARED");
  assert.equal(merged.extracted.licence_number, "PCO-OCR");
});

test("API payload and frontend display stay consistent with the resolver", () => {
  const compared = compareFieldLayers({
    documentType: "insurance_certificate",
    declared: { policy_number: "POL-D", insurance_provider: "Declared Insurer" },
    extracted: { policy_number: "POL-OCR", insurance_provider: "OCR Insurer" },
    confirmed: {},
    official: {},
  });
  const policy = compared.find((field) => field.key === "policy_number");
  assert.equal(policy?.operational, "POL-D");
  assert.equal(displayFieldDraft(policy ?? {}), "POL-D");
  assert.equal(
    formatDocumentIdentityLine({
      documentType: "insurance_certificate",
      fields: compared,
    }),
    "Certificate POL-D · Declared Insurer"
  );
  assert.equal(pickReportingValue(null, "POL-D", null), "POL-D");
});

test("OCR proposal is visible to frontend when no operational value exists", () => {
  const compared = compareFieldLayers({
    documentType: "v5c_logbook",
    declared: {},
    extracted: { vehicle_colour: "BLACK" },
    confirmed: {},
    official: {},
  });
  const colour = compared.find((field) => field.key === "vehicle_colour");
  assert.equal(colour?.operational, null);
  assert.equal(displayFieldDraft(colour ?? {}), "BLACK");
});

test("duplicate OCR import is skipped and confirmations stay untouched", () => {
  const plan = planImprovedShadowOcrImport({
    results: [shadowResult()],
    inventory: [inventoryRow()],
    currentDocuments: [
      {
        documentId: "doc-1",
        documentType: "pco_licence",
        fileFingerprint: "fp-current",
        currentVersion: "https://example.test/doc-1.pdf",
      },
    ],
    productionOcr: [{ documentId: "doc-1", fields: { licence_number: "PCO-OLD" } }],
    adminConfirmations: [{ documentId: "doc-1", fields: { licence_number: "PCO-CONFIRMED" } }],
    officialVerifications: [],
    previouslyImported: [
      {
        documentId: "doc-1",
        fields: { licence_number: "PCO-OCR" },
        fileFingerprint: "fp-current",
        templateVersion: "3c",
      },
    ],
  });
  assert.equal(plan.rows[0]?.decision, "skip_duplicate");
  assert.equal(plan.preservedConfirmationCount, 1);
});

test("stale OCR import for a replaced document is rejected", () => {
  const plan = planImprovedShadowOcrImport({
    results: [shadowResult({ fileFingerprint: "fp-old" })],
    inventory: [inventoryRow()],
    currentDocuments: [
      {
        documentId: "doc-1",
        documentType: "pco_licence",
        fileFingerprint: "fp-new",
        currentVersion: "https://example.test/doc-1-v2.pdf",
        replaced: true,
      },
    ],
    productionOcr: [],
    adminConfirmations: [{ documentId: "doc-1", fields: { licence_number: "PCO-CONFIRMED" } }],
    officialVerifications: [],
  });
  assert.equal(plan.rows[0]?.decision, "skip_replaced_document");
});

test("import preserves existing confirmations and never creates official verification", () => {
  const store: IsolatedOcrStore = {
    ocr: {},
    confirmed: { "doc-1": { documentId: "doc-1", fields: { licence_number: "PCO-CONFIRMED" } } },
    official: {},
    audit: [],
  };
  const plan = planImprovedShadowOcrImport({
    results: [shadowResult()],
    inventory: [inventoryRow()],
    currentDocuments: [
      {
        documentId: "doc-1",
        documentType: "pco_licence",
        fileFingerprint: "fp-current",
        currentVersion: "https://example.test/doc-1.pdf",
      },
    ],
    productionOcr: [],
    adminConfirmations: [{ documentId: "doc-1", fields: { licence_number: "PCO-CONFIRMED" } }],
    officialVerifications: [],
  });
  const imported = applyShadowImportToIsolatedStore({ plan, results: [shadowResult()], store });
  assert.equal(plan.rows[0]?.decision, "import");
  assert.equal(imported.ocr["doc-1"]?.fields.licence_number, "PCO-OCR");
  assert.equal(imported.confirmed["doc-1"]?.fields.licence_number, "PCO-CONFIRMED");
  assert.equal(Object.keys(imported.official).length, 0);
  assert.equal(plan.rows[0]?.createsOfficialVerification, false);
});

test("import rollback restores the isolated OCR store", () => {
  const backup: IsolatedOcrStore = {
    ocr: { "doc-1": { documentId: "doc-1", fields: { licence_number: "PCO-OLD" } } },
    confirmed: { "doc-1": { documentId: "doc-1", fields: { licence_number: "PCO-CONFIRMED" } } },
    official: {},
    audit: [],
  };
  const imported = applyShadowImportToIsolatedStore({
    plan: planImprovedShadowOcrImport({
      results: [shadowResult()],
      inventory: [inventoryRow()],
      currentDocuments: [
        {
          documentId: "doc-1",
          documentType: "pco_licence",
          fileFingerprint: "fp-current",
          currentVersion: "https://example.test/doc-1.pdf",
        },
      ],
      productionOcr: [],
      adminConfirmations: [{ documentId: "doc-1", fields: { licence_number: "PCO-CONFIRMED" } }],
      officialVerifications: [],
    }),
    results: [shadowResult()],
    store: backup,
  });
  assert.equal(imported.ocr["doc-1"]?.fields.licence_number, "PCO-OCR");
  const rolledBack = rollbackIsolatedStore(backup);
  assert.equal(rolledBack.ocr["doc-1"]?.fields.licence_number, "PCO-OLD");
  assert.equal(rolledBack.confirmed["doc-1"]?.fields.licence_number, "PCO-CONFIRMED");
});

test("Driver App compatibility projections stay aligned with operational values", () => {
  const operational = resolveOperationalFields(
    {
      declared: { licence_number: "PCO-DECLARED", expiry_date: "2027-01-01" },
      extracted: { licence_number: "PCO-OCR" },
      confirmed: { licence_number: "PCO-CONFIRMED", expiry_date: "2027-04-01", issuing_authority: "TfL" },
      official: {},
    },
    { documentType: "pco_licence" }
  );
  const projection = compatibilityProjection("pco_licence", operational);
  assert.equal(projection.licence_number, "PCO-CONFIRMED");
  assert.equal(projection.expiry_date, "2027-04-01");
  assert.equal(projection.issuing_authority, "TfL");
});
