import "../iterator-polyfill";
import { extractText } from "unpdf";

const IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
]);

function sniffMimeType(bytes: Buffer): string | null {
  if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return "application/pdf";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") {
    return "image/webp";
  }
  if (bytes.length >= 12 && bytes.toString("ascii", 4, 8) === "ftyp") {
    const brand = bytes.toString("ascii", 8, 12).toLowerCase();
    if (["heic", "heif", "mif1", "msf1", "heix", "hevc", "hevx"].includes(brand)) return "image/heic";
  }
  return null;
}

export function detectMimeType(bytes: Buffer, hinted?: string | null): string {
  const sniffed = sniffMimeType(bytes);
  if (sniffed) return sniffed;
  if (hinted && hinted !== "application/octet-stream") return hinted;
  return hinted || "application/octet-stream";
}

export function isImageMime(mimeType: string) {
  return IMAGE_TYPES.has(mimeType);
}

function cloneBytes(bytes: Buffer) {
  return Uint8Array.from(bytes);
}

export async function extractPdfText(bytes: Buffer): Promise<string> {
  const result = await extractText(cloneBytes(bytes), { mergePages: true });
  return typeof result.text === "string" ? result.text.trim() : "";
}

export async function extractPdfPageTexts(bytes: Buffer): Promise<string[]> {
  const result = await extractText(cloneBytes(bytes), { mergePages: false });
  const pages = result.text as unknown;
  if (Array.isArray(pages)) {
    return pages.map((page) => String(page || "").trim());
  }
  return typeof pages === "string" && pages.trim() ? [pages.trim()] : [];
}

export async function extractPdfPageTextsFromFile(inputPath: string): Promise<string[]> {
  const { readFile } = await import("node:fs/promises");
  return extractPdfPageTexts(await readFile(inputPath));
}

export const PDF_PAGE_SAFETY_LIMIT = 20;

export type RenderedPdfPage = {
  page: number;
  bytes: Buffer;
  blank: boolean;
  renderFailed: boolean;
  error: string | null;
};

export async function getPdfPageCount(bytes: Buffer): Promise<number> {
  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(cloneBytes(bytes));
  return pdf.numPages;
}

export async function getPdfPageCountFromFile(inputPath: string): Promise<number> {
  const { readFile } = await import("node:fs/promises");
  return getPdfPageCount(await readFile(inputPath));
}

export async function isBlankRenderedPage(bytes: Buffer): Promise<boolean> {
  if (!bytes.length) return true;
  const { createCanvas, loadImage } = await import("@napi-rs/canvas");
  const image = await loadImage(bytes);
  const width = Math.max(1, Math.min(image.width, 240));
  const height = Math.max(1, Math.round((image.height / image.width) * width));
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  context.drawImage(image, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height).data;
  let dark = 0;
  let samples = 0;
  let darkest = 255;
  for (let index = 0; index < pixels.length; index += 4) {
    const r = pixels[index] ?? 255;
    const g = pixels[index + 1] ?? 255;
    const b = pixels[index + 2] ?? 255;
    const luminance = Math.min(r, g, b);
    if (luminance < darkest) darkest = luminance;
    if (r < 245 || g < 245 || b < 245) dark += 1;
    samples += 1;
  }
  if (samples === 0) return true;
  return darkest >= 235 && dark / samples < 0.001;
}

export async function renderPdfPages(bytes: Buffer, maxPages = PDF_PAGE_SAFETY_LIMIT): Promise<Buffer[]> {
  const rendered = await renderPdfPageResults(bytes, maxPages);
  return rendered.filter((page) => !page.renderFailed && !page.blank).map((page) => page.bytes);
}

export async function renderPdfPageResults(
  bytes: Buffer,
  maxPages = PDF_PAGE_SAFETY_LIMIT
): Promise<RenderedPdfPage[]> {
  const { mkdtemp, rm, writeFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = await mkdtemp(join(tmpdir(), "vl-pdf-"));
  const inputPath = join(dir, "document.pdf");
  try {
    await writeFile(inputPath, bytes);
    return await renderPdfPageResultsFromFile(inputPath, maxPages);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function extractPdfTextFromFile(inputPath: string): Promise<string> {
  const { spawn } = await import("node:child_process");
  const { mkdtemp, readFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = await mkdtemp(join(tmpdir(), "vl-pdf-text-"));
  const outputPath = join(dir, "text.txt");
  const script = join(process.cwd(), "lib/document-intelligence/extract-pdf-text.mjs");
  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(process.execPath, [script, inputPath, outputPath], {
        stdio: ["ignore", "ignore", "pipe"],
      });
      const stderr: Buffer[] = [];
      child.stderr.on("data", (chunk) => stderr.push(Buffer.from(chunk)));
      child.on("error", reject);
      child.on("close", (code) => {
        if (code === 0) {
          resolve();
          return;
        }
        reject(new Error(Buffer.concat(stderr).toString("utf8") || "PDF text extract failed"));
      });
    });
    return (await readFile(outputPath, "utf8")).trim();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function renderPdfPageOnce(inputPath: string, page: number, outputPath: string, width: number) {
  const { spawn } = await import("node:child_process");
  const { join } = await import("node:path");
  const script = join(process.cwd(), "lib/document-intelligence/render-pdf-preview.mjs");
  await new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, [script, String(width), String(page), inputPath, outputPath], {
      stdio: ["ignore", "ignore", "pipe"],
    });
    const stderr: Buffer[] = [];
    child.stderr.on("data", (chunk) => stderr.push(Buffer.from(chunk)));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(Buffer.concat(stderr).toString("utf8") || "PDF page render failed"));
    });
  });
}

export async function renderPdfPageResultsFromFile(
  inputPath: string,
  maxPages = PDF_PAGE_SAFETY_LIMIT
): Promise<RenderedPdfPage[]> {
  const { mkdtemp, readFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const pageCount = await getPdfPageCountFromFile(inputPath);
  const limit = Math.min(pageCount, Math.max(1, maxPages));
  const pages: RenderedPdfPage[] = [];
  const dir = await mkdtemp(join(tmpdir(), "vl-pdf-page-"));

  try {
    for (let page = 1; page <= limit; page += 1) {
      const outputPath = join(dir, `page-${page}.jpg`);
      let lastError: string | null = null;
      let rendered: Buffer | null = null;
      for (const width of [1400, 1800, 1000, 800]) {
        try {
          await renderPdfPageOnce(inputPath, page, outputPath, width);
          const bytes = await readFile(outputPath);
          if (!(await isBlankRenderedPage(bytes))) {
            rendered = bytes;
            lastError = null;
            break;
          }
          lastError = "PDF page rendered blank";
          rendered = bytes;
        } catch (error) {
          lastError = error instanceof Error ? error.message : "PDF page render failed";
        }
      }
      pages.push({
        page,
        bytes: rendered || Buffer.alloc(0),
        blank: !rendered || (await isBlankRenderedPage(rendered)),
        renderFailed: !rendered,
        error: rendered && !(await isBlankRenderedPage(rendered)) ? null : lastError,
      });
    }
    return pages;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function renderPdfPagesFromFile(
  inputPath: string,
  maxPages = PDF_PAGE_SAFETY_LIMIT
): Promise<Buffer[]> {
  const pages = await renderPdfPageResultsFromFile(inputPath, maxPages);
  return pages.filter((page) => !page.renderFailed && !page.blank).map((page) => page.bytes);
}
