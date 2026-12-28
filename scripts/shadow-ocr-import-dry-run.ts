import { prepareShadowImportPlan } from "../lib/document-intelligence/shadow/import-plan";

async function main() {
  const plan = await prepareShadowImportPlan();
  const summary = {
    dryRun: plan.dryRun,
    imported: plan.imported,
    productionWrites: plan.productionWrites,
    resultHint: plan.ocrImport?.resultCount ?? 0,
    importCount: plan.ocrImport?.importCount ?? 0,
    skipCount: plan.ocrImport?.skipCount ?? 0,
    preservedConfirmationCount: plan.ocrImport?.preservedConfirmationCount ?? 0,
    decisions: plan.ocrImport?.decisions ?? {},
    correctionCount: plan.correctionCount,
    decisionCount: plan.decisionCount,
    note: plan.note,
  };
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
