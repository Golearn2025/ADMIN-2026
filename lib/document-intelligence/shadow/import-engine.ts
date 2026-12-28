import type { StructuredFields } from "../types";
import type { ShadowDocumentResult, ShadowInventoryRow } from "./types";

export type CurrentDocumentEvidence = {
  documentId: string;
  documentType: string;
  fileFingerprint: string | null;
  currentVersion: string | null;
  replaced?: boolean;
};

export type ExistingOcrEvidence = {
  documentId: string;
  fields: StructuredFields;
  fileFingerprint?: string | null;
  templateVersion?: string | null;
  sourceDocumentId?: string | null;
};

export type ShadowImportDecision =
  | "import"
  | "skip_missing_identity"
  | "skip_fingerprint_mismatch"
  | "skip_replaced_document"
  | "skip_stale_version"
  | "skip_empty_extraction"
  | "skip_duplicate";

export type ShadowImportPlanRow = {
  documentId: string;
  documentType: string;
  fileFingerprint: string | null;
  templateVersion: string | null;
  currentDocumentVersion: string | null;
  decision: ShadowImportDecision;
  reason: string;
  extractedFieldCount: number;
  preservesAdminConfirmation: boolean;
  createsOfficialVerification: false;
  existingProductionOcr: boolean;
  existingAdminConfirmation: boolean;
  existingOfficialVerification: boolean;
  pageCount: number | null;
  evidenceKeys: string[];
};

export type ShadowImportPlan = {
  dryRun: true;
  imported: false;
  productionWrites: false;
  bulkRescan: false;
  resultCount: number;
  importCount: number;
  skipCount: number;
  preservedConfirmationCount: number;
  rows: ShadowImportPlanRow[];
};

function fieldCount(fields: StructuredFields | null | undefined): number {
  return Object.entries(fields ?? {}).filter(([key, value]) => !key.startsWith("_") && Boolean(value)).length;
}

function sameFingerprint(left: string | null | undefined, right: string | null | undefined): boolean {
  if (!left || !right) return false;
  return left === right;
}

export function planImprovedShadowOcrImport(input: {
  results: ShadowDocumentResult[];
  inventory: ShadowInventoryRow[];
  currentDocuments: CurrentDocumentEvidence[];
  productionOcr: ExistingOcrEvidence[];
  adminConfirmations: ExistingOcrEvidence[];
  officialVerifications: ExistingOcrEvidence[];
  previouslyImported?: ExistingOcrEvidence[];
}): ShadowImportPlan {
  const inventoryById = new Map(input.inventory.map((row) => [row.documentId, row]));
  const currentById = new Map(input.currentDocuments.map((row) => [row.documentId, row]));
  const productionById = new Map(input.productionOcr.map((row) => [row.documentId, row]));
  const confirmedById = new Map(input.adminConfirmations.map((row) => [row.documentId, row]));
  const officialById = new Map(input.officialVerifications.map((row) => [row.documentId, row]));
  const importedById = new Map((input.previouslyImported ?? []).map((row) => [row.documentId, row]));

  const rows: ShadowImportPlanRow[] = input.results.map((result) => {
    const inventory = inventoryById.get(result.documentId);
    const current = currentById.get(result.documentId);
    const production = productionById.get(result.documentId);
    const confirmed = confirmedById.get(result.documentId) ?? (inventory?.adminConfirmed ? { documentId: result.documentId, fields: inventory.confirmedFields } : undefined);
    const official = officialById.get(result.documentId);
    const previousImport = importedById.get(result.documentId);
    const extractedFieldCount = fieldCount(result.extractedFields);
    const evidenceKeys = Object.keys(result.fieldEvidence ?? {}).filter((key) => !key.startsWith("_"));
    const base = {
      documentId: result.documentId,
      documentType: result.expectedDocumentType,
      fileFingerprint: result.fileFingerprint,
      templateVersion: result.templateVersion,
      currentDocumentVersion: current?.currentVersion ?? inventory?.fileUrl ?? null,
      extractedFieldCount,
      preservesAdminConfirmation: true,
      createsOfficialVerification: false as const,
      existingProductionOcr: Boolean(production && fieldCount(production.fields) > 0),
      existingAdminConfirmation: Boolean(confirmed && (fieldCount(confirmed.fields) > 0 || inventory?.adminConfirmed)),
      existingOfficialVerification: Boolean(official && fieldCount(official.fields) > 0),
      pageCount: result.pageCount,
      evidenceKeys,
    };

    if (!result.documentId || !result.expectedDocumentType) {
      return { ...base, decision: "skip_missing_identity", reason: "Document identity is incomplete." };
    }
    if (!current && !inventory) {
      return { ...base, decision: "skip_missing_identity", reason: "No current document inventory row exists." };
    }
    if (current?.replaced) {
      return { ...base, decision: "skip_replaced_document", reason: "The current document version replaced the scanned file." };
    }
    const expectedType = current?.documentType ?? inventory?.documentType;
    if (expectedType && expectedType !== result.expectedDocumentType) {
      return { ...base, decision: "skip_stale_version", reason: "Shadow result document type does not match the current document." };
    }
    const currentFingerprint = current?.fileFingerprint ?? null;
    if (currentFingerprint && result.fileFingerprint && !sameFingerprint(currentFingerprint, result.fileFingerprint)) {
      return { ...base, decision: "skip_fingerprint_mismatch", reason: "Shadow fingerprint does not match the current file." };
    }
    if (inventory?.fileUrl && current?.currentVersion && inventory.fileUrl !== current.currentVersion) {
      return { ...base, decision: "skip_stale_version", reason: "Inventory file version is no longer current." };
    }
    if (extractedFieldCount === 0) {
      return { ...base, decision: "skip_empty_extraction", reason: "Shadow OCR produced no structured fields." };
    }
    if (
      previousImport &&
      previousImport.fileFingerprint === result.fileFingerprint &&
      previousImport.templateVersion === result.templateVersion
    ) {
      return { ...base, decision: "skip_duplicate", reason: "The same fingerprint and template version are already imported." };
    }
    return {
      ...base,
      decision: "import",
      reason: "Import into the OCR evidence layer only. Administrator confirmations stay unchanged.",
    };
  });

  return {
    dryRun: true,
    imported: false,
    productionWrites: false,
    bulkRescan: false,
    resultCount: input.results.length,
    importCount: rows.filter((row) => row.decision === "import").length,
    skipCount: rows.filter((row) => row.decision !== "import").length,
    preservedConfirmationCount: rows.filter((row) => row.existingAdminConfirmation).length,
    rows,
  };
}

export type IsolatedOcrStore = {
  ocr: Record<string, ExistingOcrEvidence>;
  confirmed: Record<string, ExistingOcrEvidence>;
  official: Record<string, ExistingOcrEvidence>;
  audit: Array<{ documentId: string; action: string; at: string }>;
};

export function applyShadowImportToIsolatedStore(input: {
  plan: ShadowImportPlan;
  results: ShadowDocumentResult[];
  store: IsolatedOcrStore;
}): IsolatedOcrStore {
  const next: IsolatedOcrStore = {
    ocr: { ...input.store.ocr },
    confirmed: { ...input.store.confirmed },
    official: { ...input.store.official },
    audit: [...input.store.audit],
  };
  const byId = new Map(input.results.map((row) => [row.documentId, row]));
  const stamp = new Date().toISOString();

  for (const row of input.plan.rows) {
    if (row.decision !== "import") continue;
    const result = byId.get(row.documentId);
    if (!result) continue;
    next.ocr[row.documentId] = {
      documentId: row.documentId,
      fields: { ...result.extractedFields },
      fileFingerprint: result.fileFingerprint,
      templateVersion: result.templateVersion,
      sourceDocumentId: result.documentId,
    };
    next.audit.push({ documentId: row.documentId, action: "ocr_extracted_import", at: stamp });
  }
  return next;
}

export function rollbackIsolatedStore(backup: IsolatedOcrStore): IsolatedOcrStore {
  return {
    ocr: { ...backup.ocr },
    confirmed: { ...backup.confirmed },
    official: { ...backup.official },
    audit: [...backup.audit, { documentId: "*", action: "rollback", at: new Date().toISOString() }],
  };
}
