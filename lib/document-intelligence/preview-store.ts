import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseStorageObject } from "./ocr/download-document";

export function previewObjectPath(fileUrl: string, size: string) {
  const hash = createHash("sha256").update(`${fileUrl}:${size}`).digest("hex");
  return `admin-previews/${hash}.jpg`;
}

export async function readStoredPreview(fileUrl: string, size: string) {
  const admin = createAdminClient();
  const source = parseStorageObject(fileUrl);
  if (!admin || !source) return null;

  const { data, error } = await admin.storage
    .from(source.bucket)
    .download(previewObjectPath(fileUrl, size));
  if (error || !data) return null;

  const bytes = Buffer.from(await data.arrayBuffer());
  if (bytes.length === 0 || bytes.length > 400 * 1024) return null;
  return { bytes, contentType: "image/jpeg" };
}

export async function writeStoredPreview(
  fileUrl: string,
  size: string,
  bytes: Buffer
) {
  const admin = createAdminClient();
  const source = parseStorageObject(fileUrl);
  if (!admin || !source) return;

  try {
    await admin.storage.from(source.bucket).upload(previewObjectPath(fileUrl, size), bytes, {
      contentType: "image/jpeg",
      upsert: true,
    });
  } catch {
    // The generated preview can still be served if storage write fails.
  }
}
