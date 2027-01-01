"use client";

import { useEffect, useState } from "react";
import type { AcademyMediaListItem } from "@/lib/academy/media-library/types";
import { AcademyMediaAspectPreviews, AcademyMediaFrame } from "./AcademyMediaFrame";
import { AcademyMediaPicker } from "./AcademyMediaPicker";
import { apiFetch } from "@/lib/api/apiClient";

export function AcademyMediaField({
  label,
  mediaId,
  src,
  alt,
  objectPosition,
  durable = false,
  disabled,
  required,
  onChange,
}: {
  label: string;
  mediaId: string;
  src: string | null;
  alt: string;
  objectPosition?: string;
  durable?: boolean;
  disabled?: boolean;
  required?: boolean;
  onChange: (next: { mediaId: string; src: string | null; alt: string; objectPosition: string; durable: boolean }) => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [framing, setFraming] = useState(false);
  const [focal, setFocal] = useState(objectPosition ?? "50% 40%");

  useEffect(() => {
    setFocal(objectPosition ?? "50% 40%");
  }, [objectPosition, mediaId]);

  async function persistFocal(next: string) {
    setFocal(next);
    onChange({ mediaId, src, alt, objectPosition: next, durable });
    if (!mediaId) return;
    const [x, y] = next.split(" ").map((part) => Number(part.replace("%", "")));
    await apiFetch(`/api/admin/academy/media/${mediaId}`, {
      method: "PATCH",
      body: JSON.stringify({ focalPoint: { x, y } }),
    }).catch(() => undefined);
  }

  return (
    <div className="space-y-2">
      <p className="font-semibold">{label}</p>
      <AcademyMediaFrame src={src} alt={alt || label} objectPosition={focal} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="academy-outline-btn" disabled={disabled} onClick={() => setPickerOpen(true)}>
          Replace
        </button>
        <button
          type="button"
          className="academy-ghost-btn"
          disabled={disabled || !mediaId}
          onClick={() => onChange({ mediaId: "", src: null, alt: "", objectPosition: "50% 40%", durable: true })}
        >
          Remove
        </button>
        <button type="button" className="academy-ghost-btn" disabled={disabled || !src} onClick={() => setFraming((value) => !value)}>
          Adjust framing
        </button>
      </div>
      {required && !mediaId ? <p className="text-sm text-destructive">This template needs a photograph.</p> : null}
      {mediaId && !durable ? (
        <p className="academy-studio-muted text-sm">
          This photograph can be previewed here. Attaching it to a hosted course waits for private Storage approval.
        </p>
      ) : null}
      {framing && src ? (
        <div className="academy-studio-card p-3">
          <label className="block text-sm">
            Horizontal focus
            <input
              type="range"
              min={0}
              max={100}
              value={Number((focal.split(" ")[0] || "50").replace("%", ""))}
              onChange={(event) => persistFocal(`${event.target.value}% ${focal.split(" ")[1] || "40%"}`)}
            />
          </label>
          <label className="mt-2 block text-sm">
            Vertical focus
            <input
              type="range"
              min={0}
              max={100}
              value={Number((focal.split(" ")[1] || "40").replace("%", ""))}
              onChange={(event) => persistFocal(`${focal.split(" ")[0] || "50%"} ${event.target.value}%`)}
            />
          </label>
          <AcademyMediaAspectPreviews src={src} alt={alt || label} objectPosition={focal} />
          <p className="academy-studio-muted mt-2 text-sm">Framing changes the preview crop only. The original file stays unchanged.</p>
        </div>
      ) : null}
      <AcademyMediaPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(item: AcademyMediaListItem) => {
          setFocal(item.objectPosition);
          onChange({
            mediaId: item.id,
            src: item.displayUrl,
            alt: item.alt,
            objectPosition: item.objectPosition,
            durable: item.durable,
          });
          setPickerOpen(false);
        }}
      />
    </div>
  );
}
