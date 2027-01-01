export const ACADEMY_PRESENTATION = {
  foundation: {
    src: "/academy/photos/foundation-arrival.jpg",
    webp: "/academy/photos/foundation-arrival.webp",
    alt: "Vantage Lane chauffeur at a London hotel arrival",
  },
  airport: { src: "/academy/photos/04-airport.jpg", webp: "/academy/photos/04-airport.webp", alt: "Airport meet and greet" },
  interior: { src: "/academy/photos/vip-cabin.jpg", webp: "/academy/photos/vip-cabin.webp", alt: "Vehicle cabin presentation" },
  appearance: { src: "/academy/photos/03-appearance.jpg", webp: "/academy/photos/03-appearance.webp", alt: "Professional chauffeur appearance" },
  event: { src: "/academy/photos/event-team.jpg", webp: "/academy/photos/event-team.webp", alt: "Vantage Lane chauffeur team" },
  welcome: { src: "/academy/photos/01-welcome.jpg", webp: "/academy/photos/01-welcome.webp", alt: "Vantage Lane chauffeur beside a black BMW" },
};

export function AcademyPhoto({
  src,
  webp,
  alt,
  className,
}: {
  src: string;
  webp?: string;
  alt: string;
  className?: string;
}) {
  return (
    <picture>
      {webp ? <source srcSet={webp} type="image/webp" /> : null}
      <img className={className} src={src} alt={alt} />
    </picture>
  );
}
