import { copyFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extractDocument } from "../lib/document-intelligence/extraction";
import { extraDocumentLooksWrong, parseShadowExtraFields } from "../lib/document-intelligence/shadow/extras";
import { SHADOW_EXTRA_TYPES, SHADOW_STRUCTURED_TYPES } from "../lib/document-intelligence/shadow/types";
import { compareShadowFields } from "../lib/document-intelligence/shadow/compare";
import { buildShadowExceptions, extractionStatusFor } from "../lib/document-intelligence/shadow/exceptions";
import { readResults, shadowPath, writeSummary } from "../lib/document-intelligence/shadow/store";
import { buildShadowSummary } from "../lib/document-intelligence/shadow/summary";

async function preserveBaseline() {
  const baseline = shadowPath("results.phase3-baseline.jsonl");
  if (!existsSync(baseline) && existsSync(shadowPath("results.jsonl"))) {
    await copyFile(shadowPath("results.jsonl"), baseline);
  }
  const summaryBaseline = shadowPath("summary.phase3-baseline.json");
  if (!existsSync(summaryBaseline) && existsSync(shadowPath("summary.json"))) {
    await copyFile(shadowPath("summary.json"), summaryBaseline);
  }
}

async function main() {
  await preserveBaseline();
  const typeFilter = process.argv.find((arg) => arg.startsWith("--type="))?.split("=")[1];
  const results = await readResults();
  const refreshed = results.map((row) => {
    if (typeFilter && row.expectedDocumentType !== typeFilter) return row;
    if (!row.ocrText) return row;
    const extraction = extractDocument({
      slotType: row.expectedDocumentType,
      text: row.ocrText,
      pageCount: row.pageCount,
    });
    const extraFields = (SHADOW_EXTRA_TYPES as readonly string[]).includes(row.expectedDocumentType)
      ? parseShadowExtraFields(row.expectedDocumentType, row.ocrText)
      : null;
    const fields = extraFields || extraction.fields;
    const wrongExtra = extraFields ? extraDocumentLooksWrong(row.expectedDocumentType, row.ocrText) : null;
    const diffs = compareShadowFields({
      documentType: row.expectedDocumentType,
      previous: row.previousOcrFields,
      next: fields,
      confirmed: row.confirmedFields,
      declared: row.declaredFields,
    });
    const ocr = {
      providerId: row.ocrEngineVersion || "rapidocr-ppocrv6",
      text: row.ocrText,
      confidence: null,
      skipped: false,
      reason: row.error,
      pageCount: row.pageCount ?? undefined,
      pages: row.pages,
    };
    const exceptions = buildShadowExceptions({
      slotType: row.expectedDocumentType,
      ocr,
      extraction: extraFields
        ? {
            ...extraction,
            fields,
            mismatch: Boolean(wrongExtra),
            mismatchMessage: wrongExtra ? `This file looks like ${wrongExtra}, not ${row.expectedDocumentType}.` : null,
          }
        : extraction,
      diffs,
      adminConfirmed: row.adminConfirmed,
    });
    return {
      ...row,
      actualDocumentType: extraction.classification.documentType,
      issuingAuthority: extraction.classification.authority || fields.issuing_authority || null,
      insuranceProvider: fields.insurance_provider || fields.insurer || null,
      template: extraction.template,
      templateVersion: extraction.templateVersion,
      extractedFields: fields,
      fieldEvidence: extraction.evidence,
      extractionStatus: extractionStatusFor(exceptions, ocr),
      fieldDiffs: diffs,
      exceptions,
      processedAt: new Date().toISOString(),
    };
  });

  await writeFile(shadowPath("results.phase3b.jsonl"), refreshed.map((row) => JSON.stringify(row)).join("\n") + "\n", "utf8");
  await writeFile(shadowPath("results.jsonl"), refreshed.map((row) => JSON.stringify(row)).join("\n") + "\n", "utf8");
  const summary = buildShadowSummary(refreshed, {
    inventoryStructured: refreshed.filter((row) =>
      (SHADOW_STRUCTURED_TYPES as readonly string[]).includes(row.expectedDocumentType)
    ).length,
    inventoryExtras: refreshed.filter((row) =>
      (SHADOW_EXTRA_TYPES as readonly string[]).includes(row.expectedDocumentType)
    ).length,
    reextracted: true,
    extractionVersion: "2026-12-28.3b",
    previousResults: "results.phase3-baseline.jsonl",
  });
  await writeSummary(summary);
  await writeFile(shadowPath("summary.phase3b.json"), JSON.stringify(summary, null, 2), "utf8");
  console.log(JSON.stringify({ reextracted: refreshed.length, success: summary.successfullyProcessed }));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "reextract failed");
  process.exitCode = 1;
});
