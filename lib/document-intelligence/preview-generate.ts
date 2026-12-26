import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { detectMimeType } from "./ocr/read-document";
import { readDocumentHeader } from "./ocr/download-document";
import { PREVIEW_EDGE, type PreviewSize } from "./preview";

function runPreviewChild(scriptName: string, args: string[]): Promise<void> {
  const script = join(process.cwd(), "lib/document-intelligence", scriptName);
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], {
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
      reject(new Error(Buffer.concat(stderr).toString("utf8") || "Preview worker failed"));
    });
  });
}

export async function generateBrowserPreviewFromFile(
  inputPath: string,
  outputPath: string,
  hintedMime: string | null | undefined,
  size: Exclude<PreviewSize, "full">
): Promise<{ contentType: string }> {
  const header = await readDocumentHeader(inputPath);
  const mimeType = detectMimeType(header, hintedMime);
  const edge = String(PREVIEW_EDGE[size]);

  if (mimeType === "application/pdf") {
    await runPreviewChild("render-pdf-preview.mjs", [edge, "1", inputPath, outputPath]);
    return { contentType: "image/jpeg" };
  }

  if (mimeType.startsWith("image/") || mimeType === "image/heic" || mimeType === "image/heif") {
    await runPreviewChild("render-image-preview.mjs", [edge, inputPath, outputPath]);
    return { contentType: "image/jpeg" };
  }

  throw new Error("This file type cannot be previewed");
}

export async function generateBrowserPreview(
  bytes: Buffer,
  hintedMime: string | null | undefined,
  size: Exclude<PreviewSize, "full">
): Promise<{ bytes: Buffer; contentType: string }> {
  const dir = await mkdtemp(join(tmpdir(), "vl-preview-"));
  const inputPath = join(dir, "document.bin");
  const outputPath = join(dir, "preview.jpg");
  try {
    await writeFile(inputPath, bytes);
    const converted = await generateBrowserPreviewFromFile(inputPath, outputPath, hintedMime, size);
    return {
      bytes: await readFile(outputPath),
      contentType: converted.contentType,
    };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
