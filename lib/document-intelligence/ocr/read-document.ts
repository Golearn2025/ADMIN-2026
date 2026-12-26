import "../iterator-polyfill";
import { extractText, renderPageAsImage } from "unpdf";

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
  const pages: Buffer[] = [];
  const first = await extractText(cloneBytes(bytes), { mergePages: true });
  const total = Math.min(first.totalPages || 1, maxPages);
  for (let page = 1; page <= total; page += 1) {
    let image: ArrayBuffer | Uint8Array | Buffer | null = null;
    for (const scale of [2, 1, 0.6]) {
      try {
        image = await renderPageAsImage(cloneBytes(bytes), page, {
          canvasImport: () => import("@napi-rs/canvas"),
          scale,
        });
        break;
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (!/maxCanvasPixels|canvas pixels/i.test(message) || scale === 0.6) throw error;
      }
    }
    if (image) pages.push(Buffer.from(image));
  }
  return pages;
}
