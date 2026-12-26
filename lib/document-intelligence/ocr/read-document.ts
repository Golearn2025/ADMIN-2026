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
    if (["heic", "heif", "mif1", "msf1", "heix"].includes(brand)) return "image/heic";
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

export async function renderPdfPages(bytes: Buffer, maxPages = 2): Promise<Buffer[]> {
  const { spawn } = await import("node:child_process");
  const { join } = await import("node:path");
  const pages: Buffer[] = [];
  const first = await extractText(cloneBytes(bytes), { mergePages: true });
  const total = Math.min(first.totalPages || 1, maxPages);
  const script = join(process.cwd(), "lib/document-intelligence/render-pdf-preview.mjs");

  for (let page = 1; page <= total; page += 1) {
    const image = await new Promise<Buffer>((resolve, reject) => {
      const child = spawn(process.execPath, [script, "1400", String(page)], {
        stdio: ["pipe", "pipe", "pipe"],
      });
      const stdout: Buffer[] = [];
      const stderr: Buffer[] = [];
      child.stdout.on("data", (chunk) => stdout.push(Buffer.from(chunk)));
      child.stderr.on("data", (chunk) => stderr.push(Buffer.from(chunk)));
      child.on("error", reject);
      child.on("close", (code) => {
        if (code === 0) {
          resolve(Buffer.concat(stdout));
          return;
        }
        reject(new Error(Buffer.concat(stderr).toString("utf8") || "PDF page render failed"));
      });
      child.stdin.end(bytes);
    });
    pages.push(image);
  }
  return pages;
}
