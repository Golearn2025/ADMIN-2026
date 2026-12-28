import { readCorrections, readDecisions, readResults } from "./store";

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
  const [results, decisions, corrections] = await Promise.all([readResults(), readDecisions(), readCorrections()]);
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
    note: "Controlled import stays unused until an explicit production migration is authorised.",
  };
}
