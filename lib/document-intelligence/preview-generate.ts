import { spawn } from "node:child_process";
import { join } from "node:path";
import { detectMimeType } from "./ocr/read-document";
import { PREVIEW_EDGE, type PreviewSize } from "./preview";

function runPreviewChild(scriptName: string, args: string[], bytes: Buffer): Promise<Buffer> {
  const script = join(process.cwd(), "lib/document-intelligence", scriptName);
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], {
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
      reject(new Error(Buffer.concat(stderr).toString("utf8") || "Preview worker failed"));
    });
    child.stdin.end(bytes);
  });
}

export async function generateBrowserPreview(
  bytes: Buffer,
  hintedMime: string | null | undefined,
  size: Exclude<PreviewSize, "full">
): Promise<{ bytes: Buffer; contentType: string }> {
  const mimeType = detectMimeType(bytes, hintedMime);
  const edge = String(PREVIEW_EDGE[size]);

  if (mimeType === "application/pdf") {
    return {
      bytes: await runPreviewChild("render-pdf-preview.mjs", [edge, "1"], bytes),
      contentType: "image/jpeg",
    };
  }

  if (mimeType.startsWith("image/") || mimeType === "image/heic" || mimeType === "image/heif") {
    return {
      bytes: await runPreviewChild("render-image-preview.mjs", [edge], bytes),
      contentType: "image/jpeg",
    };
  }

  throw new Error("This file type cannot be previewed");
}
