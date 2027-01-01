import type { MediaView } from "../contracts";
import type { LessonContent } from "../domain";
import type { TemporaryPhoto } from "./types";

type Asset = { key: string; label: string; src: string; webp: string | null; alt: string; objectPosition: string };

const photo = (key: string, file: string, label: string, alt: string, objectPosition: string, webp = true): Asset => ({
  key,
  label,
  src: `/academy/photos/${file}.jpg`,
  webp: webp ? `/academy/photos/${file}.webp` : null,
  alt,
  objectPosition,
});

export const NEUTRAL_PHOTO = "neutral";

/** Bundled Academy assets that may stand in until a permanent photograph is chosen. */
export const TEMPORARY_PHOTOS: Asset[] = [
  photo("welcome", "01-welcome", "Chauffeur with BMW i7", "Chauffeur in a navy suit beside a black BMW i7", "34% 18%"),
  photo("arrival", "foundation-arrival", "Hotel arrival", "Chauffeur waiting beside a black car outside a hotel", "28% 22%"),
  photo("appearance", "03-appearance", "Full suit presentation", "Chauffeur in a dark suit, white shirt and champagne-gold tie", "50% 14%"),
  photo("team", "event-team", "Chauffeur team", "Team of four chauffeurs in formal suits", "50% 22%"),
  photo("interior", "02-interior", "Rear cabin interior", "Clean cream leather rear cabin", "60% 50%"),
  photo("cabin", "vip-cabin", "Rear seat and door", "Cream rear seat beside a closed passenger door", "72% 48%"),
  photo("airport", "04-airport", "Airport arrivals", "Chauffeur holding a tablet in an airport arrivals hall", "62% 16%"),
  photo("aviation", "05-aviation", "Private aviation", "Chauffeur and car waiting near a private jet", "50% 50%", false),
  { key: NEUTRAL_PHOTO, label: "Neutral placeholder", src: "", webp: null, alt: "Photograph to follow", objectPosition: "50% 50%" },
];

export function temporaryAsset(key: unknown): Asset | null {
  return TEMPORARY_PHOTOS.find((asset) => asset.key === key) ?? null;
}

export function temporaryPhoto(key: string): TemporaryPhoto {
  const asset = temporaryAsset(key) ?? TEMPORARY_PHOTOS[TEMPORARY_PHOTOS.length - 1];
  return { asset: asset.key, objectPosition: asset.objectPosition };
}

export function temporaryMediaView(value: TemporaryPhoto | undefined | null): MediaView | null {
  const asset = value ? temporaryAsset(value.asset) : null;
  if (!value || !asset) return null;
  return {
    id: `temporary:${asset.key}`,
    alt: asset.alt,
    src: asset.src || null,
    webpSrc: asset.webp,
    missing: !asset.src,
    objectPosition: value.objectPosition,
  };
}

export function isNeutralMedia(media: MediaView | null | undefined) {
  return media?.id === `temporary:${NEUTRAL_PHOTO}`;
}

/** A permanent photograph always wins over the temporary reference. */
export function lessonMedia(permanent: MediaView | null, content: Pick<LessonContent, "meta">): MediaView | null {
  return permanent ?? temporaryMediaView(content.meta?.temporaryPhoto);
}

export type PhotoStatus = "permanent" | "temporary" | "missing" | "none";

export function photoStatus(lesson: { template: string; mediaId: string | null; content: LessonContent }): PhotoStatus {
  if (lesson.mediaId) return "permanent";
  const temp = lesson.content.meta?.temporaryPhoto;
  if (temp) return temp.asset === NEUTRAL_PHOTO ? "missing" : "temporary";
  return lesson.template === "image" ? "missing" : "none";
}
