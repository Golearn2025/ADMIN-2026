import type { MediaReference } from "./domain";
import type { MediaView } from "./contracts";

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
  library: MediaReference[]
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
  return toMediaView(found);
}
