import { spawn } from "node:child_process";
import { join } from "node:path";
import convert from "heic-convert";
import { detectMimeType } from "./ocr/read-document";

export type PreviewSize = "thumb" | "preview" | "full";

export const PREVIEW_EDGE: Record<Exclude<PreviewSize, "full">, number> = {
  thumb: 160,
  preview: 1400,
};

export function isHeicMime(mimeType: string) {
  const mime = mimeType.toLowerCase();
  return mime === "image/heic" || mime === "image/heif";
}

export function parsePreviewSize(value: string | null): PreviewSize {
  if (value === "thumb" || value === "full") return value;
  return "preview";
}

async function resizePreviewImage(bytes: Buffer, maxEdge: number): Promise<Buffer> {
  const { createCanvas, loadImage } = await import("@napi-rs/canvas");
  const image = await loadImage(bytes);
  const scale = Math.min(1, maxEdge / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  context.drawImage(image, 0, 0, width, height);
  return canvas.toBuffer("image/jpeg", maxEdge <= 160 ? 72 : 82);
}

async function renderPdfPreview(bytes: Buffer, size: Exclude<PreviewSize, "full">) {
  const script = join(process.cwd(), "lib/document-intelligence/render-pdf-preview.mjs");
  return await new Promise<Buffer>((resolve, reject) => {
    const child = spawn(process.execPath, [script, String(PREVIEW_EDGE[size])], {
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
      reject(new Error(Buffer.concat(stderr).toString("utf8") || "PDF preview failed"));
    });
    child.stdin.end(bytes);
  });
}

export async function toBrowserPreview(
  bytes: Buffer,
  hintedMime?: string | null,
  size: PreviewSize = "full"
): Promise<{ bytes: Buffer; contentType: string; converted: boolean }> {
  const mimeType = detectMimeType(bytes, hintedMime);

  if (mimeType === "application/pdf") {
    if (size === "full") {
      return {
        bytes,
        contentType: "application/pdf",
        converted: false,
      };
    }
    return {
      bytes: await renderPdfPreview(bytes, size),
      contentType: "image/jpeg",
      converted: true,
    };
  }

  if (isHeicMime(mimeType)) {
    const converted = Buffer.from(
      await convert({
        buffer: bytes,
        format: "JPEG",
        quality: 0.85,
      })
    );
    if (size === "full") {
      return {
        bytes: converted,
        contentType: "image/jpeg",
        converted: true,
      };
    }
    return {
      bytes: await resizePreviewImage(converted, PREVIEW_EDGE[size]),
      contentType: "image/jpeg",
      converted: true,
    };
  }

  if (size !== "full" && mimeType.startsWith("image/")) {
    return {
      bytes: await resizePreviewImage(bytes, PREVIEW_EDGE[size]),
      contentType: "image/jpeg",
      converted: true,
    };
  }

  return {
    bytes,
    contentType: mimeType,
    converted: false,
  };
}
