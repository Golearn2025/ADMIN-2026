import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isOcrRunnableDocumentType } from "../field-catalog";
import { assertOcrDocumentAllowed, type OcrProvider, type OcrResult } from "./provider";
import { prepareImageForOcr } from "./prepare-document";
import {
  detectMimeType,
  extractPdfPageTexts,
  extractPdfPageTextsFromFile,
  getPdfPageCount,
  getPdfPageCountFromFile,
  isImageMime,
  PDF_PAGE_SAFETY_LIMIT,
  renderPdfPageResults,
  renderPdfPageResultsFromFile,
} from "./read-document";
import type { OcrPageEvidence } from "./provider";

const WORKER = join(process.cwd(), "scripts/rapidocr-worker.py");

type Pending = {
  resolve: (value: { text: string; confidence: number | null }) => void;
  reject: (error: Error) => void;
};

let worker: ChildProcessWithoutNullStreams | null = null;
let ready: Promise<void> | null = null;
let buffer = "";
const queue: Pending[] = [];
let busy = false;
const waiting: Array<() => void> = [];

function pythonPath() {
  if (process.env.RAPIDOCR_PYTHON) return process.env.RAPIDOCR_PYTHON;
  const local = join(process.cwd(), ".cache/ocr-venv/bin/python");
  if (existsSync(local)) return local;
  return "python3";
}

function startWorker() {
  if (worker && ready) return ready;
  worker = spawn(pythonPath(), [WORKER, "--serve"], {
    stdio: ["pipe", "pipe", "pipe"],
  });
  ready = new Promise((resolve, reject) => {
    const onData = (chunk: Buffer | string) => {
      buffer += String(chunk);
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const parsed = JSON.parse(line) as {
            ready?: boolean;
            text?: string;
            confidence?: number | null;
            error?: string;
          };
          if (parsed.ready) {
            resolve();
            continue;
          }
          const pending = queue.shift();
          busy = false;
          const next = waiting.shift();
          if (next) next();
          if (!pending) continue;
          if (parsed.error) pending.reject(new Error(parsed.error));
          else {
            pending.resolve({
              text: parsed.text || "",
              confidence: typeof parsed.confidence === "number" ? parsed.confidence : null,
            });
          }
        } catch {
          const pending = queue.shift();
          busy = false;
          pending?.reject(new Error("RapidOCR worker returned invalid JSON"));
        }
      }
    };
    worker?.stdout.on("data", onData);
    worker?.stderr.on("data", () => undefined);
    worker?.on("error", reject);
    worker?.on("exit", (code) => {
      worker = null;
      ready = null;
      while (queue.length) {
        queue.shift()?.reject(new Error(`RapidOCR worker exited (${code ?? "unknown"})`));
      }
    });
  });
  return ready;
}

async function recognizePath(imagePath: string) {
  await startWorker();
  if (busy) {
    await new Promise<void>((resolve) => waiting.push(resolve));
  }
  busy = true;
  return new Promise<{ text: string; confidence: number | null }>((resolve, reject) => {
    queue.push({ resolve, reject });
    worker?.stdin.write(`${imagePath}\n`);
  });
}

async function recognizeImage(bytes: Buffer): Promise<{ text: string; confidence: number | null }> {
  const dir = await mkdtemp(join(tmpdir(), "vl-ocr-"));
  const imagePath = join(dir, "document.bin");
  try {
    await writeFile(imagePath, bytes);
    return await recognizePath(imagePath);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export function stopRapidOcrWorker() {
  worker?.kill();
  worker = null;
  ready = null;
  buffer = "";
  busy = false;
  queue.length = 0;
  waiting.length = 0;
}

const SHADOW_OCR_TYPES = new Set([
  "pco_licence",
  "driving_licence",
  "phv_licence",
  "insurance_certificate",
  "mot_certificate",
  "v5c_logbook",
  "operator_licence",
  "electronic_counterpart",
  "hire_agreement",
  "proof_of_identity",
  "proof_of_address",
  "bank_statement",
]);

export async function recognizeShadowDocument(input: {
  bytes: Buffer;
  mimeType: string;
  documentType: string;
  filePath?: string;
}): Promise<OcrResult> {
  if (!SHADOW_OCR_TYPES.has(input.documentType)) {
    throw new Error(`Shadow OCR is not allowed for document type ${input.documentType}`);
  }
  return recognizePrepared(input);
}

async function recognizePrepared(input: {
  bytes: Buffer;
  mimeType: string;
  documentType: string;
  filePath?: string;
}): Promise<OcrResult> {
    const mimeType = detectMimeType(input.bytes, input.mimeType);

    if (mimeType === "application/pdf") {
      const pageCount = input.filePath
        ? await getPdfPageCountFromFile(input.filePath)
        : await getPdfPageCount(input.bytes);
      const nativePages = input.filePath
        ? await extractPdfPageTextsFromFile(input.filePath)
        : await extractPdfPageTexts(input.bytes);
      const limit = Math.min(pageCount, PDF_PAGE_SAFETY_LIMIT);
      const needsOcr = Array.from({ length: limit }, (_, index) => {
        const native = nativePages[index] || "";
        return native.replace(/\s+/g, " ").length < 40;
      }).some(Boolean);

      const rendered = needsOcr
        ? input.filePath
          ? await renderPdfPageResultsFromFile(input.filePath, PDF_PAGE_SAFETY_LIMIT)
          : await renderPdfPageResults(input.bytes, PDF_PAGE_SAFETY_LIMIT)
        : [];
      const renderedByPage = new Map(rendered.map((page) => [page.page, page]));
      const texts: string[] = [];
      const scores: number[] = [];
      const pages: OcrPageEvidence[] = [];

      for (let pageNumber = 1; pageNumber <= limit; pageNumber += 1) {
        const native = nativePages[pageNumber - 1] || "";
        if (native.replace(/\s+/g, " ").length >= 40) {
          texts.push(`---PAGE ${pageNumber}---\n${native}`);
          scores.push(1);
          pages.push({
            page: pageNumber,
            status: "EXTRACTED",
            textLength: native.length,
            confidence: 1,
            blank: false,
            flags: ["native_pdf_text"],
            error: null,
          });
          continue;
        }

        const page = renderedByPage.get(pageNumber);
        if (!page || page.renderFailed || page.blank) {
          pages.push({
            page: pageNumber,
            status: "PROCESSING_ERROR",
            textLength: 0,
            confidence: null,
            blank: Boolean(page?.blank),
            flags: page?.blank ? ["blank_render"] : ["render_failed"],
            error: page?.error || "PDF page could not be rendered",
          });
          continue;
        }
        const recognized = await recognizeImage(page.bytes);
        const text = recognized.text.trim();
        if (text) texts.push(`---PAGE ${pageNumber}---\n${text}`);
        if (recognized.confidence != null) scores.push(recognized.confidence);
        pages.push({
          page: pageNumber,
          status: text ? "EXTRACTED" : "UNREADABLE",
          textLength: text.length,
          confidence: recognized.confidence,
          blank: false,
          flags: text ? [] : ["no_text"],
          error: null,
        });
      }

      if (pageCount > limit) {
        pages.push({
          page: limit + 1,
          status: "PROCESSING_ERROR",
          textLength: 0,
          confidence: null,
          blank: false,
          flags: ["page_limit"],
          error: `PDF has ${pageCount} pages; OCR processed the first ${limit}`,
        });
      }
      const usable = pages.some((page) => page.status === "EXTRACTED");
      return {
        providerId: "rapidocr-ppocrv6",
        text: texts.join("\n"),
        confidence: scores.length
          ? scores.reduce((sum, value) => sum + value, 0) / scores.length
          : null,
        skipped: !usable,
        reason: usable ? null : "PDF pages could not be rendered or read",
        pages,
        pageCount,
      };
    }

    if (!isImageMime(mimeType)) {
      return {
        providerId: "rapidocr-ppocrv6",
        text: "",
        confidence: null,
        skipped: true,
        reason: "This file type cannot be read by OCR",
      };
    }

    const sourceBytes = input.filePath
      ? await (await import("node:fs/promises")).readFile(input.filePath)
      : input.bytes;
    const prepared = await prepareImageForOcr({
      bytes: sourceBytes,
      mimeType,
      filePath: input.filePath,
    });
    const recognized = await recognizeImage(prepared.bytes);
    const text = recognized.text.trim();
    return {
      providerId: "rapidocr-ppocrv6",
      text: recognized.text,
      confidence: recognized.confidence,
      skipped: false,
      reason: null,
      qualityFlags: prepared.flags,
      pageCount: 1,
      pages: [
        {
          page: 1,
          status: text ? "EXTRACTED" : "UNREADABLE",
          textLength: text.length,
          confidence: recognized.confidence,
          blank: false,
          flags: prepared.flags,
          error: null,
        },
      ],
    };
}

export const rapidOcrProvider: OcrProvider = {
  id: "rapidocr-ppocrv6",
  supports(documentType: string, mimeType: string) {
    return (
      isOcrRunnableDocumentType(documentType) &&
      (isImageMime(mimeType) || mimeType === "application/pdf")
    );
  },
  async recognize(input): Promise<OcrResult> {
    assertOcrDocumentAllowed(input.documentType);
    return recognizePrepared(input);
  },
};
