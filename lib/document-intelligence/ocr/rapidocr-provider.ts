import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isOcrSupportedDocumentType } from "../field-catalog";
import { assertOcrDocumentAllowed, type OcrProvider, type OcrResult } from "./provider";
import {
  detectMimeType,
  extractPdfText,
  extractPdfTextFromFile,
  isImageMime,
  renderPdfPages,
  renderPdfPagesFromFile,
} from "./read-document";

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

export const rapidOcrProvider: OcrProvider = {
  id: "rapidocr-ppocrv6",
  supports(documentType: string, mimeType: string) {
    return (
      isOcrSupportedDocumentType(documentType) &&
      (isImageMime(mimeType) || mimeType === "application/pdf")
    );
  },
  async recognize(input): Promise<OcrResult> {
    assertOcrDocumentAllowed(input.documentType);
    const mimeType = detectMimeType(input.bytes, input.mimeType);

    if (mimeType === "application/pdf") {
      const nativeText = input.filePath
        ? await extractPdfTextFromFile(input.filePath)
        : await extractPdfText(input.bytes);
      if (nativeText.replace(/\s+/g, " ").length >= 40) {
        return {
          providerId: "rapidocr-ppocrv6",
          text: nativeText,
          confidence: 1,
          skipped: false,
          reason: null,
        };
      }

      const pages = input.filePath
        ? await renderPdfPagesFromFile(input.filePath, 2)
        : await renderPdfPages(input.bytes, 2);
      const texts: string[] = [];
      const scores: number[] = [];
      for (const page of pages) {
        const recognized = await recognizeImage(page);
        if (recognized.text.trim()) texts.push(recognized.text);
        if (recognized.confidence != null) scores.push(recognized.confidence);
      }
      return {
        providerId: "rapidocr-ppocrv6",
        text: texts.join("\n"),
        confidence: scores.length
          ? scores.reduce((sum, value) => sum + value, 0) / scores.length
          : null,
        skipped: false,
        reason: null,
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

    const recognized = input.filePath
      ? await recognizePath(input.filePath)
      : await recognizeImage(input.bytes);
    return {
      providerId: "rapidocr-ppocrv6",
      text: recognized.text,
      confidence: recognized.confidence,
      skipped: false,
      reason: null,
    };
  },
};
