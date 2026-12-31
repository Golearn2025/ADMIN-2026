import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseStorageObject } from "./ocr/download-document";

export function previewObjectPath(fileUrl: string, size: string) {
  const hash = createHash("sha256").update(`${fileUrl}:${size}`).digest("hex");
  return `admin-previews/${hash}.jpg`;
}

async function storedPreviewExists(signedUrl: string) {
  const ranged = await fetch(signedUrl, {
    method: "GET",
    headers: { Range: "bytes=0-0" },
  });
  if (ranged.ok || ranged.status === 206) return true;
  if (ranged.status === 400 || ranged.status === 405 || ranged.status === 416) {
    const full = await fetch(signedUrl, { method: "GET" });
    return full.ok;
  }
  return false;
}

export async function createSignedStoredPreviewUrl(
  fileUrl: string,
  size: string,
  expiresIn = 60
): Promise<string | null> {
  const admin = createAdminClient();
  const source = parseStorageObject(fileUrl);
  if (!admin || !source) return null;

  const objectPath = previewObjectPath(fileUrl, size);
  const { data, error } = await admin.storage
    .from(source.bucket)
    .createSignedUrl(objectPath, expiresIn);
  if (error || !data?.signedUrl) return null;
  if (!(await storedPreviewExists(data.signedUrl))) return null;
  return data.signedUrl;
}

const signedPreviewCache = new Map<string, { url: string; expiresAt: number }>();

export async function getCachedSignedStoredPreviewUrl(fileUrl: string, size: string, expiresIn = 60) {
  const key = `${fileUrl}:${size}`;
  const cached = signedPreviewCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.url;
  const signed = await createSignedStoredPreviewUrl(fileUrl, size, expiresIn);
  if (!signed) return null;
  signedPreviewCache.set(key, { url: signed, expiresAt: Date.now() + Math.min(45_000, expiresIn * 1000 - 5_000) });
  if (signedPreviewCache.size > 80) {
    const oldest = signedPreviewCache.keys().next().value;
    if (oldest) signedPreviewCache.delete(oldest);
  }
  return signed;
}

export async function writeStoredPreviewFile(
  fileUrl: string,
  size: string,
  outputPath: string
) {
  const admin = createAdminClient();
  const source = parseStorageObject(fileUrl);
  if (!admin || !source) {
    throw new Error("Document preview could not be stored");
  }

  const bytes = await readFile(outputPath);
  if (bytes.length === 0) {
    throw new Error("Document preview is empty");
  }

  const { error } = await admin.storage
    .from(source.bucket)
    .upload(previewObjectPath(fileUrl, size), bytes, {
      contentType: "image/jpeg",
      upsert: true,
    });
  if (error) throw new Error(error.message);
}

export async function writeStoredPreview(
  fileUrl: string,
  size: string,
  bytes: Buffer
) {
  const admin = createAdminClient();
  const source = parseStorageObject(fileUrl);
  if (!admin || !source) {
    throw new Error("Document preview could not be stored");
  }

  const { error } = await admin.storage
    .from(source.bucket)
    .upload(previewObjectPath(fileUrl, size), bytes, {
      contentType: "image/jpeg",
      upsert: true,
    });
  if (error) throw new Error(error.message);
}
