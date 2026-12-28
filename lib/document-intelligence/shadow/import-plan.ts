import { planImprovedShadowOcrImport } from "./import-engine";
import { readCorrections, readDecisions, readInventory, readResults } from "./store";

export type ShadowImportPlanRow = {
  documentId: string;
  fileFingerprint: string | null;
  templateVersion: string | null;
  fieldName: string | null;
  administratorDecision: string;
  correctedValue: string | null;
  correctionReason: string | null;
  reviewedAt: string;
  productionTarget: "document_fields_and_audit";
};

export async function prepareShadowImportPlan() {
  const [results, decisions, corrections, inventory] = await Promise.all([
    readResults(),
    readDecisions(),
    readCorrections(),
    readInventory(),
  ]);
  const ocrPlan = planImprovedShadowOcrImport({
    results,
    inventory,
    currentDocuments: inventory.map((row) => ({
      documentId: row.documentId,
      documentType: row.documentType,
      fileFingerprint: results.find((item) => item.documentId === row.documentId)?.fileFingerprint ?? null,
      currentVersion: row.fileUrl,
    })),
    productionOcr: inventory
      .filter((row) => Object.values(row.previousOcrFields ?? {}).some(Boolean))
      .map((row) => ({ documentId: row.documentId, fields: row.previousOcrFields })),
    adminConfirmations: inventory
      .filter((row) => row.adminConfirmed)
      .map((row) => ({ documentId: row.documentId, fields: row.confirmedFields })),
    officialVerifications: [],
  });
  const byId = new Map(results.map((row) => [row.documentId, row]));
  const rows: ShadowImportPlanRow[] = corrections.map((item) => ({
    documentId: item.documentId,
    fileFingerprint: item.fileFingerprint || byId.get(item.documentId)?.fileFingerprint || null,
    templateVersion: item.templateVersion || byId.get(item.documentId)?.templateVersion || null,
    fieldName: item.fieldName,
    administratorDecision: item.administratorDecision,
    correctedValue: item.correctedValue,
    correctionReason: item.correctionReason,
    reviewedAt: item.reviewedAt,
    productionTarget: "document_fields_and_audit",
  }));

  return {
    dryRun: true,
    imported: false,
    productionWrites: false,
    decisionCount: decisions.length,
    correctionCount: corrections.length,
    rows,
    ocrImport: {
      resultCount: ocrPlan.resultCount,
      importCount: ocrPlan.importCount,
      skipCount: ocrPlan.skipCount,
      preservedConfirmationCount: ocrPlan.preservedConfirmationCount,
      decisions: ocrPlan.rows.reduce<Record<string, number>>((counts, row) => {
        counts[row.decision] = (counts[row.decision] ?? 0) + 1;
        return counts;
      }, {}),
    },
    note: "Controlled import stays unused until an explicit production migration is authorised. OCR import writes only the ocr_extracted layer.",
  };
}
