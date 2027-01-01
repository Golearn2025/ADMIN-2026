import type { MediaReference } from "./domain";
import type { MediaView } from "./contracts";
import { isObjectPosition } from "./media-library/framing";

export const PLACEHOLDER_MEDIA_ID = "media-welcome-placeholder";
export const PLACEHOLDER_PUBLIC_JPG = "/academy/photos/01-welcome.jpg";
export const PLACEHOLDER_PUBLIC_WEBP = "/academy/photos/01-welcome.webp";

export function toMediaView(media: MediaReference | null | undefined): MediaView | null {
  if (!media) return null;
  const src = media.localPublicPath;
  const webpSrc = media.webpPublicPath;
  return {
    id: media.id,
    alt: media.alt,
    src,
    webpSrc,
    missing: !src,
    ...(media.objectPosition ? { objectPosition: media.objectPosition } : {}),
  };
}

export function resolveOptionalMedia(
  mediaId: string | null | undefined,
  library: MediaReference[],
  objectPosition?: string | null
): MediaView | null {
  if (!mediaId) return null;
  const found = library.find((item) => item.id === mediaId);
  if (!found) {
    return {
      id: mediaId,
      alt: "Media reference is missing and can be replaced independently.",
      src: null,
      webpSrc: null,
      missing: true,
    };
  }
  const view = toMediaView(found);
  return view && objectPosition ? { ...view, objectPosition } : view;
}

/** Framing for one use. Unspecified framing survives only while the same photograph stays. */
export function resolveFraming(requested: unknown, mediaId: string | null, previousId: string | null, previous?: string | null) {
  if (!mediaId) return null;
  if (isObjectPosition(requested)) return requested;
  if (requested === undefined && mediaId === previousId) return previous ?? null;
  return null;
}
