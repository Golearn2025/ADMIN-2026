import { AcademySignedImage } from "@/components/academy/AcademySignedImage";
import type { MediaView } from "@/lib/academy/contracts";
import { isNeutralMedia } from "@/lib/academy/programme/photos";

type AcademyHeroImageProps = {
  media: MediaView | null;
};

export function AcademyHeroImage({ media }: AcademyHeroImageProps) {
  if (!media) return null;
  if (isNeutralMedia(media)) {
    return (
      <div className="academy-c-hero academy-c-hero-neutral" role="img" aria-label={media.alt}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/academy/brand/vantage-lane-monogram.png" alt="" />
        <span>Photograph to follow</span>
      </div>
    );
  }
  if (media.missing || !media.src) {
    return (
      <div className="academy-c-hero academy-c-hero-fallback" role="img" aria-label={media.alt}>
        Photograph unavailable. The lesson continues without an image.
      </div>
    );
  }
  return (
    <figure className="academy-c-hero">
      <picture>
        {media.webpSrc ? <source srcSet={media.webpSrc} type="image/webp" /> : null}
        <AcademySignedImage src={media.src} alt={media.alt} style={{ objectPosition: media.objectPosition ?? "50% 40%" }} />
      </picture>
    </figure>
  );
}
