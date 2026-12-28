import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { extractDocument } from "../lib/document-intelligence/extraction";
import { downloadDocumentToFile } from "../lib/document-intelligence/ocr/download-document";
import { OCR_MAX_ATTEMPTS, withOcrTimeout } from "../lib/document-intelligence/ocr/ocr-job-recovery";
import { recognizeShadowDocument, stopRapidOcrWorker } from "../lib/document-intelligence/ocr/rapidocr-provider";
import { detectMimeType } from "../lib/document-intelligence/ocr/read-document";
import { compareShadowFields } from "../lib/document-intelligence/shadow/compare";
import { buildShadowExceptions, extractionStatusFor } from "../lib/document-intelligence/shadow/exceptions";
import {
  appendResult,
  readInventory,
  readResults,
  writeInventory,
  writeProgress,
  writeSummary,
} from "../lib/document-intelligence/shadow/store";
import { buildShadowSummary } from "../lib/document-intelligence/shadow/summary";
import {
  SHADOW_EXTRA_TYPES,
  SHADOW_STRUCTURED_TYPES,
  type ShadowDocumentResult,
  type ShadowInventoryRow,
} from "../lib/document-intelligence/shadow/types";
import type { StructuredFields } from "../lib/document-intelligence/types";
import { readFileSync } from "node:fs";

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

function asFields(value: unknown): StructuredFields {
  if (!value || typeof value !== "object") return {};
  const out: StructuredFields = {};
  for (const [key, field] of Object.entries(value as Record<string, unknown>)) {
    out[key] = field == null ? null : String(field);
  }
  return out;
}

async function fetchAll<T>(query: {
  range: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
}) {
  const rows: T[] = [];
  const pageSize = 200;
  for (let from = 0; from < 5000; from += pageSize) {
    const { data, error } = await query.range(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }
  return rows;
}

function createShadowClient(url: string, key: string) {
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function loadInventory(supabase: ReturnType<typeof createShadowClient>, includeExtras: boolean) {
  const structured = await fetchAll<Record<string, unknown>>(
    supabase
      .from("admin_document_extraction_v1")
      .select(
        "document_id, driver_id, vehicle_id, entity_type, document_type, status, file_url, mime_type, admin_confirmed, declared_fields, extracted_fields"
      )
      .order("document_id")
  );

  const extras: ShadowInventoryRow[] = [];
  if (includeExtras) {
    const counterparts = await fetchAll<Record<string, unknown>>(
      supabase
        .from("driver_documents")
        .select("id, driver_id, document_type, status, file_url, mime_type")
        .eq("document_type", "electronic_counterpart")
        .not("file_url", "is", null)
        .order("id")
    );
    for (const row of counterparts) {
      extras.push({
        documentId: String(row.id),
        driverId: row.driver_id ? String(row.driver_id) : null,
        vehicleId: null,
        entityType: "driver_document",
        documentType: "electronic_counterpart",
        status: row.status ? String(row.status) : null,
        fileUrl: String(row.file_url),
        mimeType: row.mime_type ? String(row.mime_type) : null,
        adminConfirmed: false,
        declaredFields: {},
        previousOcrFields: {},
        confirmedFields: {},
      });
    }

    const agreements = await fetchAll<Record<string, unknown>>(
      supabase
        .from("vehicle_documents")
        .select("id, vehicle_id, document_type, status, file_url, mime_type")
        .eq("document_type", "hire_agreement")
        .not("file_url", "is", null)
        .order("id")
    );
    for (const row of agreements) {
      extras.push({
        documentId: String(row.id),
        driverId: null,
        vehicleId: row.vehicle_id ? String(row.vehicle_id) : null,
        entityType: "vehicle_document",
        documentType: "hire_agreement",
        status: row.status ? String(row.status) : null,
        fileUrl: String(row.file_url),
        mimeType: row.mime_type ? String(row.mime_type) : null,
        adminConfirmed: false,
        declaredFields: {},
        previousOcrFields: {},
        confirmedFields: {},
      });
    }
  }

  const confirmedRows = await fetchAll<Record<string, unknown>>(
    supabase.from("document_field_sets").select("document_id, fields").eq("layer", "admin_confirmed")
  );
  const confirmedById = new Map(confirmedRows.map((row) => [String(row.document_id), asFields(row.fields)]));

  const inventory: ShadowInventoryRow[] = structured
    .filter((row) => row.file_url && SHADOW_STRUCTURED_TYPES.includes(row.document_type as never))
    .map((row) => ({
      documentId: String(row.document_id),
      driverId: row.driver_id ? String(row.driver_id) : null,
      vehicleId: row.vehicle_id ? String(row.vehicle_id) : null,
      entityType: String(row.entity_type),
      documentType: String(row.document_type),
      status: row.status ? String(row.status) : null,
      fileUrl: String(row.file_url),
      mimeType: row.mime_type ? String(row.mime_type) : null,
      adminConfirmed: Boolean(row.admin_confirmed),
      declaredFields: asFields(row.declared_fields),
      previousOcrFields: asFields(row.extracted_fields),
      confirmedFields: confirmedById.get(String(row.document_id)) || {},
    }));

  return [...inventory, ...extras];
}

async function processOne(row: ShadowInventoryRow): Promise<ShadowDocumentResult> {
  const started = Date.now();
  const dir = await mkdtemp(join(tmpdir(), "vl-shadow-"));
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
        const diffs = compareShadowFields({
          documentType: row.documentType,
          previous: row.previousOcrFields,
          next: extraction.fields,
          confirmed: row.confirmedFields,
          declared: row.declaredFields,
        });
        const exceptions = buildShadowExceptions({
          slotType: row.documentType,
          ocr,
          extraction,
          diffs,
          adminConfirmed: row.adminConfirmed,
        });
        return {
          documentId: row.documentId,
          driverId: row.driverId,
          vehicleId: row.vehicleId,
          entityType: row.entityType,
          expectedDocumentType: row.documentType,
          actualDocumentType: extraction.classification.documentType,
          issuingAuthority: extraction.classification.authority || extraction.fields.issuing_authority || null,
          insuranceProvider: extraction.fields.insurance_provider || extraction.fields.insurer || null,
          template: extraction.template,
          templateVersion: extraction.templateVersion,
          ocrEngineVersion: extraction.ocrEngineVersion,
          fileFingerprint: fingerprint,
          mimeType,
          pageCount: ocr.pageCount ?? ocr.pages?.length ?? 1,
          pagesProcessed:
            (ocr.pages || []).filter((page) => !page.flags.includes("page_limit") && page.status === "EXTRACTED")
              .length || (ocr.text.trim() ? 1 : 0),
          pages: ocr.pages || [],
          extractedFields: extraction.fields,
          fieldEvidence: extraction.evidence,
          extractionStatus: extractionStatusFor(exceptions, ocr),
          ocrText: ocr.text || null,
          processingDurationMs: Date.now() - started,
          previousOcrFields: row.previousOcrFields,
          declaredFields: row.declaredFields,
          confirmedFields: row.confirmedFields,
          adminConfirmed: row.adminConfirmed,
          fieldDiffs: diffs,
          exceptions,
          error: ocr.skipped ? ocr.reason : null,
          processedAt: new Date().toISOString(),
        };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error("Shadow OCR failed");
      }
    }
    throw lastError || new Error("Shadow OCR failed");
  } catch (error) {
    return {
      documentId: row.documentId,
      driverId: row.driverId,
      vehicleId: row.vehicleId,
      entityType: row.entityType,
      expectedDocumentType: row.documentType,
      actualDocumentType: null,
      issuingAuthority: null,
      insuranceProvider: null,
      template: null,
      templateVersion: null,
      ocrEngineVersion: "rapidocr-ppocrv6",
      fileFingerprint: null,
      mimeType: row.mimeType,
      pageCount: null,
      pagesProcessed: 0,
      pages: [],
      extractedFields: {},
      fieldEvidence: {},
      extractionStatus: "PROCESSING_ERROR",
      ocrText: null,
      processingDurationMs: Date.now() - started,
      previousOcrFields: row.previousOcrFields,
      declaredFields: row.declaredFields,
      confirmedFields: row.confirmedFields,
      adminConfirmed: row.adminConfirmed,
      fieldDiffs: [],
      exceptions: [
        {
          category: "processing_failure",
          severity: "critical",
          fieldKey: null,
          reason: error instanceof Error ? error.message : "Shadow OCR failed",
          recommendedAction: "Retry locally in shadow mode",
        },
      ],
      error: error instanceof Error ? error.message : "Shadow OCR failed",
      processedAt: new Date().toISOString(),
    };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function main() {
  loadEnv(join(process.cwd(), ".env.local"));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("missing supabase env");

  const includeExtras = process.argv.includes("--extras");
  const structuredOnly = !includeExtras || process.argv.includes("--structured");
  const limitArg = process.argv.find((arg) => arg.startsWith("--limit="));
  const limit = limitArg ? Number(limitArg.split("=")[1]) : null;

  const supabase = createShadowClient(url, key);
  const inventory = await loadInventory(supabase, includeExtras);
  await writeInventory(inventory);

  const existing = await readResults();
  const done = new Set(existing.map((row) => row.documentId));
  let queue = inventory.filter((row) =>
    structuredOnly ? (SHADOW_STRUCTURED_TYPES as readonly string[]).includes(row.documentType) : true
  );
  if (includeExtras && process.argv.includes("--extras-only")) {
    queue = inventory.filter((row) => (SHADOW_EXTRA_TYPES as readonly string[]).includes(row.documentType));
  }
  queue = queue.filter((row) => !done.has(row.documentId));
  if (limit && Number.isFinite(limit)) queue = queue.slice(0, limit);

  const totalTarget = inventory.filter((row) =>
    structuredOnly && !process.argv.includes("--extras-only")
      ? (SHADOW_STRUCTURED_TYPES as readonly string[]).includes(row.documentType)
      : true
  ).length;

  console.log(
    JSON.stringify({
      inventory: inventory.length,
      structured: inventory.filter((row) => (SHADOW_STRUCTURED_TYPES as readonly string[]).includes(row.documentType))
        .length,
      extras: inventory.filter((row) => (SHADOW_EXTRA_TYPES as readonly string[]).includes(row.documentType)).length,
      alreadyProcessed: done.size,
      remaining: queue.length,
    })
  );

  let processed = 0;
  for (const row of queue) {
    const result = await processOne(row);
    await appendResult(result);
    processed += 1;
    await writeProgress({
      processedNow: processed,
      remaining: queue.length - processed,
      lastDocumentType: row.documentType,
      lastStatus: result.extractionStatus,
      updatedAt: new Date().toISOString(),
    });
    if (processed % 10 === 0 || processed === queue.length) {
      console.log(
        JSON.stringify({
          processedNow: processed,
          remaining: queue.length - processed,
          lastStatus: result.extractionStatus,
          lastType: row.documentType,
        })
      );
    }
  }

  const results = await readResults();
  const summary = buildShadowSummary(results, {
    inventoryStructured: inventory.filter((row) =>
      (SHADOW_STRUCTURED_TYPES as readonly string[]).includes(row.documentType)
    ).length,
    inventoryExtras: inventory.filter((row) => (SHADOW_EXTRA_TYPES as readonly string[]).includes(row.documentType))
      .length,
    target: totalTarget,
  });
  await writeSummary(summary);
  console.log(
    JSON.stringify({
      done: true,
      documents: summary.documents,
      success: summary.successfullyProcessed,
      failed: summary.processingFailures,
      pages: summary.pagesProcessed,
    })
  );
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "shadow audit failed");
    process.exitCode = 1;
  })
  .finally(() => {
    stopRapidOcrWorker();
  });
