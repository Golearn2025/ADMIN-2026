import { createWriteStream } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createAdminClient } from "@/lib/supabase/admin";

export const MAX_DOCUMENT_BYTES = 12 * 1024 * 1024;

export function parseStorageObject(fileUrl: string): { bucket: string; path: string } | null {
  try {
    const url = new URL(fileUrl);
    const markers = ["/storage/v1/object/public/", "/storage/v1/object/sign/", "/storage/v1/object/authenticated/"];
    for (const marker of markers) {
      const index = url.pathname.indexOf(marker);
      if (index === -1) continue;
      const rest = decodeURIComponent(url.pathname.slice(index + marker.length));
      const slash = rest.indexOf("/");
      if (slash <= 0) return null;
      return { bucket: rest.slice(0, slash), path: rest.slice(slash + 1) };
    }
    return null;
  } catch {
    return null;
  }
}

export function isAllowedDocumentUrl(fileUrl: string) {
  try {
    const url = new URL(fileUrl);
    return (
      url.protocol === "https:" &&
      url.hostname.endsWith(".supabase.co") &&
      url.pathname.includes("/storage/v1/object/")
    );
  } catch {
    return false;
  }
}

async function blobToLimitedBuffer(data: Blob): Promise<Buffer> {
  if (typeof data.size === "number" && data.size > MAX_DOCUMENT_BYTES) {
    throw new Error("Document file is too large to scan");
  }
  const bytes = Buffer.from(await data.arrayBuffer());
  if (bytes.length > MAX_DOCUMENT_BYTES) throw new Error("Document file is too large to scan");
  return bytes;
}

export async function downloadDocumentBytes(fileUrl: string): Promise<Buffer> {
  if (!isAllowedDocumentUrl(fileUrl)) {
    throw new Error("Document file location is not allowed");
  }

  const admin = createAdminClient();
  const storageObject = parseStorageObject(fileUrl);
  if (admin && storageObject) {
    const { data, error } = await admin.storage
      .from(storageObject.bucket)
      .download(storageObject.path);
    if (!error && data) {
      return blobToLimitedBuffer(data);
    }
  }

  const response = await fetch(fileUrl);
  if (!response.ok) throw new Error("Document file could not be downloaded");
  const length = Number(response.headers.get("content-length") || 0);
  if (length > MAX_DOCUMENT_BYTES) throw new Error("Document file is too large to scan");
  if (!response.body) {
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > MAX_DOCUMENT_BYTES) throw new Error("Document file is too large to scan");
    return bytes;
  }

  const dir = await mkdtemp(join(tmpdir(), "vl-doc-"));
  const filePath = join(dir, "document.bin");
  try {
    await pipeline(Readable.fromWeb(response.body as never), createWriteStream(filePath));
    const { readFile, stat } = await import("node:fs/promises");
    const info = await stat(filePath);
    if (info.size > MAX_DOCUMENT_BYTES) throw new Error("Document file is too large to scan");
    return await readFile(filePath);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function downloadDocumentToFile(fileUrl: string, filePath: string): Promise<number> {
  const bytes = await downloadDocumentBytes(fileUrl);
  await writeFile(filePath, bytes);
  return bytes.length;
}

export async function createSignedDocumentUrl(fileUrl: string, expiresIn = 60): Promise<string | null> {
  if (!isAllowedDocumentUrl(fileUrl)) return null;
  const admin = createAdminClient();
  const storageObject = parseStorageObject(fileUrl);
  if (!admin || !storageObject) return null;
  const { data, error } = await admin.storage
    .from(storageObject.bucket)
    .createSignedUrl(storageObject.path, expiresIn);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}
