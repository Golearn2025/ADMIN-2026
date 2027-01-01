import type { MediaView } from "@/lib/academy/contracts";
import { DEFAULT_OBJECT_POSITION } from "@/lib/academy/media-library/framing";
import { AcademySignedImage } from "@/components/academy/AcademySignedImage";
export const ACADEMY_PHOTO_CROP = {
  foundation: "28% 22%",
  airport: "62% 16%",
  interior: "72% 48%",
  appearance: "50% 14%",
  event: "50% 22%",
  welcome: "34% 18%",
} as const;

export const ACADEMY_PRESENTATION = {
  foundation: {
    src: "/academy/photos/foundation-arrival.jpg",
    webp: "/academy/photos/foundation-arrival.webp",
    alt: "Vantage Lane chauffeur at a London hotel arrival",
    objectPosition: ACADEMY_PHOTO_CROP.foundation,
  },
  airport: {
    src: "/academy/photos/04-airport.jpg",
    webp: "/academy/photos/04-airport.webp",
    alt: "Airport meet and greet",
    objectPosition: ACADEMY_PHOTO_CROP.airport,
  },
  interior: {
    src: "/academy/photos/vip-cabin.jpg",
    webp: "/academy/photos/vip-cabin.webp",
    alt: "Vehicle cabin presentation",
    objectPosition: ACADEMY_PHOTO_CROP.interior,
  },
  appearance: {
    src: "/academy/photos/03-appearance.jpg",
    webp: "/academy/photos/03-appearance.webp",
    alt: "Professional chauffeur appearance",
    objectPosition: ACADEMY_PHOTO_CROP.appearance,
  },
  event: {
    src: "/academy/photos/event-team.jpg",
    webp: "/academy/photos/event-team.webp",
    alt: "Vantage Lane chauffeur team",
    objectPosition: ACADEMY_PHOTO_CROP.event,
  },
  welcome: {
    src: "/academy/photos/01-welcome.jpg",
    webp: "/academy/photos/01-welcome.webp",
    alt: "Vantage Lane chauffeur beside a black BMW",
    objectPosition: ACADEMY_PHOTO_CROP.welcome,
  },
};

export function AcademyPhoto({
  src,
  webp,
  alt,
  className,
  objectPosition = ACADEMY_PHOTO_CROP.foundation,
}: {
  src: string;
  webp?: string;
  alt: string;
  className?: string;
  objectPosition?: string;
}) {
  return (
    <picture className={`academy-photo ${className ?? ""}`.trim()}>
      {webp ? <source srcSet={webp} type="image/webp" /> : null}
      <AcademySignedImage src={src} alt={alt} style={{ objectPosition }} />
    </picture>
  );
}

/** The saved course cover, or the demo photograph when the course has none. */
export function AcademyCourseCover({ cover }: { cover: MediaView | null | undefined }) {
  if (!cover?.src || cover.missing) return <AcademyPhoto {...ACADEMY_PRESENTATION.foundation} />;
  return <AcademyPhoto src={cover.src} webp={cover.webpSrc ?? undefined} alt={cover.alt} objectPosition={cover.objectPosition ?? DEFAULT_OBJECT_POSITION} />;
}
