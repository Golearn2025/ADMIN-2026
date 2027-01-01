"use client";

const ASPECTS = [
  { id: "16:9", label: "16:9", ratio: "16 / 9" },
  { id: "3:2", label: "3:2", ratio: "3 / 2" },
  { id: "4:3", label: "4:3", ratio: "4 / 3" },
  { id: "1:1", label: "1:1", ratio: "1 / 1" },
  { id: "portrait", label: "Portrait", ratio: "3 / 4" },
] as const;

export function AcademyMediaFrame({
  src,
  alt,
  objectPosition,
  aspect = "16 / 9",
  className,
}: {
  src: string | null;
  alt: string;
  objectPosition?: string;
  aspect?: string;
  className?: string;
}) {
  return (
    <div className={`academy-media-frame ${className ?? ""}`.trim()} style={{ aspectRatio: aspect }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} style={{ objectPosition: objectPosition ?? "50% 40%" }} />
      ) : (
        <span className="academy-studio-muted">No photograph</span>
      )}
    </div>
  );
}

export function AcademyMediaAspectPreviews({
  src,
  alt,
  objectPosition,
}: {
  src: string | null;
  alt: string;
  objectPosition?: string;
}) {
  return (
    <div className="academy-media-aspects">
      {ASPECTS.map((item) => (
        <figure key={item.id}>
          <AcademyMediaFrame src={src} alt={`${alt} ${item.label}`} objectPosition={objectPosition} aspect={item.ratio} />
          <figcaption>{item.label}</figcaption>
        </figure>
      ))}
    </div>
  );
}
