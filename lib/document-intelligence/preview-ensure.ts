import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { downloadDocumentToFile } from "./ocr/download-document";
import { generateBrowserPreviewFromFile } from "./preview-generate";
import { withPreviewSlot } from "./preview-queue";
import {
  createSignedStoredPreviewUrl,
  writeStoredPreviewFile,
} from "./preview-store";

const PREVIEW_SIZES = ["thumb", "preview"] as const;

export async function ensureStoredPreviews(
  fileUrl: string,
  mimeType?: string | null
) {
  const missing: Array<(typeof PREVIEW_SIZES)[number]> = [];
  for (const size of PREVIEW_SIZES) {
    const signed = await createSignedStoredPreviewUrl(fileUrl, size);
    if (!signed) missing.push(size);
  }
  if (missing.length === 0) return;

  await withPreviewSlot(async () => {
    const stillMissing: Array<(typeof PREVIEW_SIZES)[number]> = [];
    for (const size of missing) {
      const signed = await createSignedStoredPreviewUrl(fileUrl, size);
      if (!signed) stillMissing.push(size);
    }
    if (stillMissing.length === 0) return;

    const dir = await mkdtemp(join(tmpdir(), "vl-preview-"));
    const inputPath = join(dir, "document.bin");
    try {
      await downloadDocumentToFile(fileUrl, inputPath);
      for (const size of stillMissing) {
        const outputPath = join(dir, `${size}.jpg`);
        await generateBrowserPreviewFromFile(inputPath, outputPath, mimeType, size);
        await writeStoredPreviewFile(fileUrl, size, outputPath);
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
}

export function kickDocumentPreviews(fileUrl: string | null | undefined, mimeType?: string | null) {
  if (!fileUrl) return;
  void ensureStoredPreviews(fileUrl, mimeType).catch((error) => {
    console.error("[document-preview]", error instanceof Error ? error.message : error);
  });
}
