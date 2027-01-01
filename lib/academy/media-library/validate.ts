import { detectMimeType } from "@/lib/document-intelligence/ocr/read-document";

import { ACADEMY_MEDIA_MAX_BYTES } from "./framing";

export { ACADEMY_MEDIA_MAX_BYTES, clampFocalPoint, objectPositionFromFocal } from "./framing";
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
    return { ok: false, error: "Photographs must be 10 MB or smaller." };
  }
  // Only the file signature is trusted. The browser-supplied type is ignored.
  const mimeType = detectMimeType(input.bytes, null);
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

