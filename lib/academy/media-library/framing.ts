// Below the 10 MiB request buffer of Next.js middleware.
export const ACADEMY_MEDIA_MAX_BYTES = 10_000_000;
export const ACADEMY_MEDIA_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif";
export const ACADEMY_MEDIA_FORMATS = "JPEG, PNG, WebP or HEIC, up to 10 MB";
export const DEFAULT_OBJECT_POSITION = "50% 40%";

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

export function focalFromObjectPosition(value: string | null | undefined): { x: number; y: number } {
  const match = /^(\d+(?:\.\d+)?)% (\d+(?:\.\d+)?)%$/.exec(value ?? "");
  return match ? clampFocalPoint({ x: Number(match[1]), y: Number(match[2]) }) : { x: 50, y: 40 };
}

export function isObjectPosition(value: unknown): value is string {
  return typeof value === "string" && /^(\d{1,2}|100)% (\d{1,2}|100)%$/.test(value);
}

/** Stable, authorised address of a stored photograph. Signed URLs never enter saved or draft state. */
export function storedMediaUrl(mediaId: string, variant: "original" | "display" | "thumb") {
  return `/api/admin/academy/media/${encodeURIComponent(mediaId)}/file?variant=${variant}&stored=1`;
}

export function parseStoredMediaUrl(src: string | null | undefined) {
  const match = /^\/api\/admin\/academy\/media\/([0-9a-f-]{36})\/file\?variant=(display|thumb)&stored=1$/i.exec(src ?? "");
  return match ? { id: match[1], variant: match[2] as "display" | "thumb" } : null;
}
