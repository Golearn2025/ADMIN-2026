import { copyFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extractDocument } from "../lib/document-intelligence/extraction";
import { downloadDocumentToFile } from "../lib/document-intelligence/ocr/download-document";
import { OCR_MAX_ATTEMPTS, withOcrTimeout } from "../lib/document-intelligence/ocr/ocr-job-recovery";
import { recognizeShadowDocument, stopRapidOcrWorker } from "../lib/document-intelligence/ocr/rapidocr-provider";
import { detectMimeType } from "../lib/document-intelligence/ocr/read-document";
import { extraDocumentLooksWrong, parseShadowExtraFields } from "../lib/document-intelligence/shadow/extras";
import { compareShadowFields } from "../lib/document-intelligence/shadow/compare";
import { buildShadowExceptions, extractionStatusFor } from "../lib/document-intelligence/shadow/exceptions";
import { appendResult, readInventory, readResults, shadowPath, writeSummary } from "../lib/document-intelligence/shadow/store";
import { buildShadowSummary } from "../lib/document-intelligence/shadow/summary";
import { SHADOW_EXTRA_TYPES, type ShadowDocumentResult, type ShadowInventoryRow } from "../lib/document-intelligence/shadow/types";

function loadEnv(filePath: string) {
  const text = readFileSync(filePath, "utf8");
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

async function processOne(row: ShadowInventoryRow, previous: ShadowDocumentResult): Promise<ShadowDocumentResult> {
  const started = Date.now();
  const dir = await mkdtemp(join(tmpdir(), "vl-shadow-retry-"));
  const filePath = join(dir, "document.bin");
  try {
    await downloadDocumentToFile(row.fileUrl, filePath);
    const bytes = await readFile(filePath);
    const fingerprint = createHash("sha256").update(bytes).digest("hex");
    const mimeType = detectMimeType(bytes, row.mimeType);
    let lastError: Error | null = null;
    for (let attempt = 1; attempt <= OCR_MAX_ATTEMPTS; attempt += 1) {
      try {
        const ocr = await withOcrTimeout(
          recognizeShadowDocument({
            bytes,
            mimeType,
            documentType: row.documentType,
            filePath,
          })
        );
        const extraction = extractDocument({
          slotType: row.documentType,
          text: ocr.text,
          pageCount: ocr.pageCount,
        });
        const extraFields = (SHADOW_EXTRA_TYPES as readonly string[]).includes(row.documentType)
          ? parseShadowExtraFields(row.documentType, ocr.text)
          : null;
        const fields = extraFields || extraction.fields;
        const wrongExtra = extraFields ? extraDocumentLooksWrong(row.documentType, ocr.text) : null;
        const diffs = compareShadowFields({
          documentType: row.documentType,
          previous: previous.previousOcrFields,
          next: fields,
          confirmed: previous.confirmedFields,
          declared: previous.declaredFields,
        });
        const exceptions = buildShadowExceptions({
          slotType: row.documentType,
          ocr,
          extraction: extraFields
            ? {
                ...extraction,
                fields,
                mismatch: Boolean(wrongExtra),
                mismatchMessage: wrongExtra ? `This file looks like ${wrongExtra}, not ${row.documentType}.` : null,
              }
            : extraction,
          diffs,
          adminConfirmed: previous.adminConfirmed,
        });
        return {
          ...previous,
          actualDocumentType: extraction.classification.documentType,
          issuingAuthority: extraction.classification.authority || fields.issuing_authority || null,
          insuranceProvider: fields.insurance_provider || fields.insurer || null,
          template: extraction.template,
          templateVersion: extraction.templateVersion,
          ocrEngineVersion: ocr.providerId,
          fileFingerprint: fingerprint,
          mimeType,
          pageCount: ocr.pageCount ?? previous.pageCount,
          pagesProcessed: ocr.pages?.filter((page) => page.status === "EXTRACTED").length || (ocr.text.trim() ? 1 : 0),
          pages: ocr.pages || [],
          extractedFields: fields,
          fieldEvidence: extraction.evidence,
          extractionStatus: extractionStatusFor(exceptions, ocr),
          ocrText: ocr.text,
          processingDurationMs: Date.now() - started,
          fieldDiffs: diffs,
          exceptions,
          error: ocr.reason,
          processedAt: new Date().toISOString(),
        };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error("Shadow OCR retry failed");
      }
    }
    throw lastError || new Error("Shadow OCR retry failed");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function main() {
  loadEnv(join(process.cwd(), ".env.local"));
  if (!existsSync(shadowPath("results.phase3-baseline.jsonl")) && existsSync(shadowPath("results.jsonl"))) {
    await copyFile(shadowPath("results.jsonl"), shadowPath("results.phase3-baseline.jsonl"));
  }
  const [inventory, results] = await Promise.all([readInventory(), readResults()]);
  const inventoryById = new Map(inventory.map((row) => [row.documentId, row]));
  const empty = results.filter((row) => !(row.ocrText || "").trim());
  console.log(JSON.stringify({ emptyOcrDocuments: empty.length }));
  let recovered = 0;
  for (const row of empty) {
    const source = inventoryById.get(row.documentId);
    if (!source) continue;
    const next = await processOne(source, row);
    await appendResult(next);
    if ((next.ocrText || "").trim()) recovered += 1;
    console.log(
      JSON.stringify({
        retriedType: next.expectedDocumentType,
        recoveredText: Boolean((next.ocrText || "").trim()),
        status: next.extractionStatus,
      })
    );
  }
  const refreshed = await readResults();
  await writeSummary(
    buildShadowSummary(refreshed, {
      retriedEmptyOcr: empty.length,
      recoveredEmptyOcr: recovered,
      extractionVersion: "2026-12-28.3b",
    })
  );
  console.log(JSON.stringify({ retried: empty.length, recovered }));
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "empty OCR retry failed");
    process.exitCode = 1;
  })
  .finally(() => {
    stopRapidOcrWorker();
  });
