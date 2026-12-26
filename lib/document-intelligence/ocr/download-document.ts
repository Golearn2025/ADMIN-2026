import { createWriteStream } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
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
    if (!url.pathname.includes("/storage/v1/object/")) return false;
    if (url.protocol === "https:" && url.hostname.endsWith(".supabase.co")) return true;
    if (process.env.NODE_ENV === "production") return false;
    return (
      url.protocol === "http:" &&
      (url.hostname === "127.0.0.1" || url.hostname === "localhost")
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

async function streamResponseToFile(response: Response, filePath: string): Promise<number> {
  const length = Number(response.headers.get("content-length") || 0);
  if (length > MAX_DOCUMENT_BYTES) throw new Error("Document file is too large to scan");
  if (!response.body) throw new Error("Document file could not be downloaded");

  await pipeline(Readable.fromWeb(response.body as never), createWriteStream(filePath));
  const { stat } = await import("node:fs/promises");
  const info = await stat(filePath);
  if (info.size > MAX_DOCUMENT_BYTES) throw new Error("Document file is too large to scan");
  return info.size;
}

export async function downloadDocumentToFile(fileUrl: string, filePath: string): Promise<number> {
  if (!isAllowedDocumentUrl(fileUrl)) {
    throw new Error("Document file location is not allowed");
  }

  const signedUrl = await createSignedDocumentUrl(fileUrl, 60);
  const response = await fetch(signedUrl || fileUrl);
  if (!response.ok) throw new Error("Document file could not be downloaded");
  return streamResponseToFile(response, filePath);
}

export async function readDocumentHeader(filePath: string, length = 32): Promise<Buffer> {
  const { open } = await import("node:fs/promises");
  const handle = await open(filePath, "r");
  try {
    const bytes = Buffer.alloc(length);
    const result = await handle.read(bytes, 0, length, 0);
    return bytes.subarray(0, result.bytesRead);
  } finally {
    await handle.close();
  }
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
