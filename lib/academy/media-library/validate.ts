import { detectMimeType } from "@/lib/document-intelligence/ocr/read-document";

export const ACADEMY_MEDIA_MAX_BYTES = 12 * 1024 * 1024;
export const ACADEMY_MEDIA_MIN_EDGE = 320;
export const ACADEMY_MEDIA_MAX_EDGE = 8000;
export const ACADEMY_MEDIA_ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);

export type AcademyMediaValidation =
  | { ok: true; mimeType: string }
  | { ok: false; error: string };

export function validateAcademyMediaUpload(input: {
  bytes: Buffer;
  fileName: string;
  hintedMime?: string | null;
}): AcademyMediaValidation {
  if (!input.bytes.length) return { ok: false, error: "The file is empty." };
  if (input.bytes.length > ACADEMY_MEDIA_MAX_BYTES) {
    return { ok: false, error: "Photographs must be 12 MB or smaller." };
  }
  const mimeType = detectMimeType(input.bytes, input.hintedMime);
  const normalised = mimeType === "image/jpg" ? "image/jpeg" : mimeType;
  if (!ACADEMY_MEDIA_ALLOWED_MIME.has(normalised) && normalised !== "image/heic") {
    return { ok: false, error: "Use a JPEG, PNG, WebP or HEIC photograph." };
  }
  return { ok: true, mimeType: normalised === "image/heif" ? "image/heic" : normalised };
}

export function validateAcademyMediaDimensions(width: number, height: number): AcademyMediaValidation {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    return { ok: false, error: "The photograph dimensions could not be read." };
  }
  if (Math.min(width, height) < ACADEMY_MEDIA_MIN_EDGE) {
    return { ok: false, error: "Photographs must be at least 320 pixels on the shortest side." };
  }
  if (Math.max(width, height) > ACADEMY_MEDIA_MAX_EDGE) {
    return { ok: false, error: "Photographs must be 8000 pixels or smaller on the longest side." };
  }
  return { ok: true, mimeType: "image/jpeg" };
}

export function clampFocalPoint(value: unknown): { x: number; y: number } {
  const record = value && typeof value === "object" ? (value as { x?: unknown; y?: unknown }) : {};
  const x = typeof record.x === "number" ? record.x : Number(record.x);
  const y = typeof record.y === "number" ? record.y : Number(record.y);
  return {
    x: Number.isFinite(x) ? Math.min(100, Math.max(0, x)) : 50,
    y: Number.isFinite(y) ? Math.min(100, Math.max(0, y)) : 50,
  };
}

export function objectPositionFromFocal(focal: { x: number; y: number }) {
  return `${Math.round(focal.x)}% ${Math.round(focal.y)}%`;
}
