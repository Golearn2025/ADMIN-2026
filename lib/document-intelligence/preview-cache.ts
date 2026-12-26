import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

type PreviewCacheEntry = {
  bytes: Buffer;
  contentType: string;
  expiresAt: number;
};

const MAX_ENTRIES = 40;
const MAX_TOTAL_BYTES = 8 * 1024 * 1024;
const MAX_ENTRY_BYTES = 400 * 1024;
const TTL_MS = 24 * 60 * 60 * 1000;
const cache = new Map<string, PreviewCacheEntry>();
const DISK_DIR = join(tmpdir(), "admin-document-previews");

function cacheBytes() {
  let total = 0;
  for (const entry of cache.values()) total += entry.bytes.length;
  return total;
}

function evictIfNeeded() {
  while (cache.size > MAX_ENTRIES || cacheBytes() > MAX_TOTAL_BYTES) {
    const oldest = cache.keys().next().value;
    if (!oldest) break;
    cache.delete(oldest);
  }
}

export function previewCacheKey(input: {
  entityType: string;
  documentId: string;
  fileUrl: string;
  size: string;
}) {
  return `${input.entityType}:${input.documentId}:${input.size}:${input.fileUrl}`;
}

function diskPath(key: string) {
  return join(DISK_DIR, createHash("sha256").update(key).digest("hex"));
}

export function readPreviewCache(key: string) {
  const entry = cache.get(key);
  if (entry) {
    if (entry.expiresAt < Date.now()) {
      cache.delete(key);
    } else {
      cache.delete(key);
      cache.set(key, entry);
      return entry;
    }
  }

  try {
    const raw = readFileSync(diskPath(key));
    const contentTypeLength = raw.readUInt8(0);
    const contentType = raw.subarray(1, 1 + contentTypeLength).toString("utf8");
    const bytes = raw.subarray(1 + contentTypeLength);
    if (bytes.length > MAX_ENTRY_BYTES) return null;
    const restored = {
      bytes,
      contentType,
      expiresAt: Date.now() + TTL_MS,
    };
    cache.set(key, restored);
    evictIfNeeded();
    return restored;
  } catch {
    return null;
  }
}

export function writePreviewCache(
  key: string,
  value: { bytes: Buffer; contentType: string }
) {
  if (value.bytes.length > MAX_ENTRY_BYTES) return;

  cache.set(key, {
    bytes: value.bytes,
    contentType: value.contentType,
    expiresAt: Date.now() + TTL_MS,
  });
  evictIfNeeded();

  try {
    mkdirSync(DISK_DIR, { recursive: true });
    const typeBytes = Buffer.from(value.contentType, "utf8");
    writeFileSync(
      diskPath(key),
      Buffer.concat([Buffer.from([typeBytes.length]), typeBytes, value.bytes])
    );
  } catch {
    // Disk cache is optional. The stored preview remains the source of truth.
  }
}
