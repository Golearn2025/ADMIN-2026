import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import PDFDocument from "pdfkit";
import { prepareImageForOcr } from "./ocr/prepare-document";
import {
  canRetryOcrJob,
  isStaleOcrJob,
  nextOcrAttempt,
} from "./ocr/ocr-job-recovery";
import {
  detectMimeType,
  getPdfPageCount,
  isBlankRenderedPage,
  renderPdfPageResults,
} from "./ocr/read-document";
import { rapidOcrProvider, stopRapidOcrWorker } from "./ocr/rapidocr-provider";

function pdfWithPages(pageCount: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 50 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    for (let page = 1; page <= pageCount; page += 1) {
      if (page > 1) doc.addPage();
      doc.fontSize(18).text(`Synthetic licence page ${page}`);
      doc.text("Private Hire Vehicle Licence");
      doc.text("Expiry date 12 October 2026");
    }
    doc.end();
  });
}

test("file type is detected from bytes even when the hint is wrong", () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const pdf = Buffer.from("%PDF-1.4 synthetic");
  assert.equal(detectMimeType(jpeg, "application/octet-stream"), "image/jpeg");
  assert.equal(detectMimeType(pdf, "image/jpeg"), "application/pdf");
});

test("HEIC fixture converts to an oriented JPEG for OCR", async () => {
  const heic = readFileSync(join(process.cwd(), "lib/document-intelligence/fixtures/tiny.heic"));
  assert.equal(detectMimeType(heic, "application/octet-stream"), "image/heic");
  const prepared = await prepareImageForOcr({ bytes: heic, mimeType: "image/heic" });
  assert.equal(prepared.mimeType, "image/jpeg");
  assert.equal(prepared.bytes[0], 0xff);
  assert.equal(prepared.bytes[1], 0xd8);
  assert.equal(prepared.convertedFrom, "image/heic");
});

test("PDF OCR renders every page instead of stopping at page 2", async () => {
  const pdf = await pdfWithPages(3);
  assert.equal(await getPdfPageCount(pdf), 3);
  const pages = await renderPdfPageResults(pdf);
  assert.equal(pages.length, 3);
  assert.equal(pages.every((page) => !page.renderFailed && !page.blank), true);
});

test("blank PDF renders are detected", async () => {
  const { createCanvas } = await import("@napi-rs/canvas");
  const canvas = createCanvas(200, 200);
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, 200, 200);
  const blank = canvas.toBuffer("image/jpeg", 80);
  assert.equal(await isBlankRenderedPage(blank), true);

  context.fillStyle = "#111111";
  context.font = "20px sans-serif";
  context.fillText("HELLO PAGE ONE", 12, 40);
  const sparse = canvas.toBuffer("image/jpeg", 80);
  assert.equal(await isBlankRenderedPage(sparse), false);
});

test("stale OCR jobs can be identified without retrying production", () => {
  const now = Date.parse("2026-12-27T18:00:00.000Z");
  assert.equal(isStaleOcrJob("2026-12-27T17:50:00.000Z", now), false);
  assert.equal(isStaleOcrJob("2026-12-27T17:40:00.000Z", now), true);
  assert.equal(canRetryOcrJob(1), true);
  assert.equal(canRetryOcrJob(3), false);
  assert.equal(nextOcrAttempt(1), 2);
});

test("RapidOCR reads a synthetic HEIC-compatible JPEG licence image path", async () => {
  const heic = readFileSync(join(process.cwd(), "lib/document-intelligence/fixtures/tiny.heic"));
  try {
    const result = await rapidOcrProvider.recognize({
      bytes: heic,
      mimeType: "application/octet-stream",
      documentType: "driving_licence",
    });
    assert.equal(result.skipped, false);
    assert.equal(result.pageCount, 1);
    assert.equal(result.pages?.[0]?.page, 1);
  } finally {
    stopRapidOcrWorker();
  }
});
