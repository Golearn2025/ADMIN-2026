import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

type PreviewCacheEntry = {
  bytes: Buffer;
  contentType: string;
  expiresAt: number;
};

const MAX_ENTRIES = 120;
const TTL_MS = 24 * 60 * 60 * 1000;
const cache = new Map<string, PreviewCacheEntry>();
const DISK_DIR = join(tmpdir(), "admin-document-previews");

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
    const restored = {
      bytes,
      contentType,
      expiresAt: Date.now() + TTL_MS,
    };
    cache.set(key, restored);
    return restored;
  } catch {
    return null;
  }
}

export function writePreviewCache(
  key: string,
  value: { bytes: Buffer; contentType: string }
) {
  if (cache.size >= MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, {
    bytes: value.bytes,
    contentType: value.contentType,
    expiresAt: Date.now() + TTL_MS,
  });

  try {
    mkdirSync(DISK_DIR, { recursive: true });
    const typeBytes = Buffer.from(value.contentType, "utf8");
    writeFileSync(
      diskPath(key),
      Buffer.concat([Buffer.from([typeBytes.length]), typeBytes, value.bytes])
    );
  } catch {
    // Memory cache is enough if the disk write fails.
  }
}
