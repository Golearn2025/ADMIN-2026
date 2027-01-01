"use client";

import { ImageIcon } from "lucide-react";
import { DEFAULT_OBJECT_POSITION, focalFromObjectPosition, objectPositionFromFocal } from "@/lib/academy/media-library/framing";

const ASPECTS = [
  { label: "16:9", ratio: "16 / 9" },
  { label: "3:2", ratio: "3 / 2" },
  { label: "4:3", ratio: "4 / 3" },
  { label: "1:1", ratio: "1 / 1" },
  { label: "Portrait", ratio: "3 / 4" },
];

export function AcademyMediaFrame({
  src,
  alt,
  objectPosition,
  aspect = "16 / 9",
  className,
  children,
}: {
  src: string | null;
  alt: string;
  objectPosition?: string;
  aspect?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <span className={`academy-media-frame ${className ?? ""}`.trim()} style={{ aspectRatio: aspect }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading="lazy" style={{ objectPosition: objectPosition ?? DEFAULT_OBJECT_POSITION }} />
      ) : (
        <span className="academy-media-missing">
          <ImageIcon size={22} aria-hidden="true" />
          Photograph unavailable
        </span>
      )}
      {children}
    </span>
  );
}

export function AcademyMediaAspectPreviews({ src, alt, objectPosition }: { src: string | null; alt: string; objectPosition?: string }) {
  return (
    <div className="academy-media-aspects">
      {ASPECTS.map((item) => (
        <figure key={item.label}>
          <AcademyMediaFrame src={src} alt={`${alt}, ${item.label} preview`} objectPosition={objectPosition} aspect={item.ratio} />
          <figcaption>{item.label}</figcaption>
        </figure>
      ))}
    </div>
  );
}

export function AcademyFramingControls({
  src,
  alt,
  objectPosition,
  onChange,
}: {
  src: string | null;
  alt: string;
  objectPosition: string;
  onChange: (next: string) => void;
}) {
  const focal = focalFromObjectPosition(objectPosition);
  return (
    <div className="academy-framing">
      <p className="academy-hint">Click the most important part of the photograph to keep it in view. The original image is never changed.</p>
      <button
        type="button"
        className="academy-framing-target"
        aria-label="Set the focus point on the photograph"
        onClick={(event) => {
          if (event.detail === 0) return;
          const box = event.currentTarget.getBoundingClientRect();
          onChange(
            objectPositionFromFocal({
              x: Math.min(100, Math.max(0, ((event.clientX - box.left) / box.width) * 100)),
              y: Math.min(100, Math.max(0, ((event.clientY - box.top) / box.height) * 100)),
            })
          );
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src ? <img src={src} alt={alt} /> : null}
        <span className="academy-framing-dot" style={{ left: `${focal.x}%`, top: `${focal.y}%` }} />
      </button>
      <div className="academy-framing-sliders">
        <label>
          Left to right
          <input type="range" min={0} max={100} value={focal.x} onChange={(event) => onChange(objectPositionFromFocal({ ...focal, x: Number(event.target.value) }))} />
        </label>
        <label>
          Top to bottom
          <input type="range" min={0} max={100} value={focal.y} onChange={(event) => onChange(objectPositionFromFocal({ ...focal, y: Number(event.target.value) }))} />
        </label>
      </div>
      <AcademyMediaAspectPreviews src={src} alt={alt} objectPosition={objectPosition} />
    </div>
  );
}
