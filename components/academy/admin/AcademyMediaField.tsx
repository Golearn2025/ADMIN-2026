"use client";

import { useRef, useState } from "react";
import { Crop, ImagePlus, Images, RefreshCw, Trash2, Upload } from "lucide-react";
import { MEDIA_UNAVAILABLE_MESSAGE, NO_MEDIA, type LessonMediaChoice } from "@/lib/academy/lesson-draft";
import { ACADEMY_MEDIA_ACCEPT, ACADEMY_MEDIA_FORMATS, parseStoredMediaUrl } from "@/lib/academy/media-library/framing";
import type { AcademyMediaListItem } from "@/lib/academy/media-library/types";
import { AcademyFramingControls, AcademyMediaFrame } from "./AcademyMediaFrame";
import { AcademyMediaPicker } from "./AcademyMediaPicker";
import { uploadMediaFile } from "./academy-media-client";

export function AcademyMediaField({
  value,
  disabled,
  required,
  error,
  onChange,
}: {
  value: LessonMediaChoice;
  disabled?: boolean;
  required?: boolean;
  error?: string | null;
  onChange: (next: LessonMediaChoice) => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [framing, setFraming] = useState(false);
  const [over, setOver] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [failed, setFailed] = useState<{ file: File; message: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  function choose(item: AcademyMediaListItem) {
    setFailed(null);
    setPickerOpen(false);
    setFraming(false);
    onChange({ mediaId: item.id, src: item.displayUrl, alt: item.alt, objectPosition: item.objectPosition, durable: item.durable });
  }

  async function upload(file: File) {
    setFailed(null);
    setProgress(0);
    try {
      choose(await uploadMediaFile("/api/admin/academy/media", file, { onProgress: setProgress }));
    } catch (err) {
      setFailed({ file, message: err instanceof Error ? err.message : "The photograph could not be uploaded." });
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="academy-media-field">
      <div className="academy-label-row">
        <span className="academy-label">Photograph</span>
        <span className="academy-tag">{required ? "Required" : "Optional"}</span>
      </div>
      {value.mediaId ? (
        <>
          <AcademyMediaFrame src={value.src} alt={value.alt} objectPosition={value.objectPosition} className="academy-media-selected" />
          {disabled ? null : (
            <div className="academy-actions">
              <button type="button" className="academy-outline-btn" onClick={() => setPickerOpen(true)}>
                <RefreshCw size={15} /> Replace
              </button>
              <button type="button" className="academy-outline-btn" disabled={!value.src} aria-expanded={framing} onClick={() => setFraming((open) => !open)}>
                <Crop size={15} /> {framing ? "Done framing" : "Adjust framing"}
              </button>
              <button type="button" className="academy-ghost-btn" onClick={() => { setFraming(false); onChange(NO_MEDIA); }}>
                <Trash2 size={15} /> Remove
              </button>
            </div>
          )}
          {!value.durable && !error ? <p className="academy-notice">{MEDIA_UNAVAILABLE_MESSAGE}</p> : null}
          {framing && value.src ? (
            <>
              {value.durable && !parseStoredMediaUrl(value.src) ? <p className="academy-notice">Framing changes here are for preview only and will not be saved yet. To keep a change, adjust it in the Media Library.</p> : null}
              <AcademyFramingControls src={value.src} alt={value.alt} objectPosition={value.objectPosition} onChange={(objectPosition) => onChange({ ...value, objectPosition })} />
            </>
          ) : null}
        </>
      ) : disabled ? (
        <p className="academy-hint">No photograph.</p>
      ) : (
        <div
          className="academy-dropzone"
          data-over={over ? "true" : "false"}
          onDragOver={(event) => { event.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setOver(false);
            const file = event.dataTransfer.files?.[0];
            if (file && progress === null) void upload(file);
          }}
        >
          <ImagePlus size={26} strokeWidth={1.6} aria-hidden="true" />
          <strong>Add a photograph</strong>
          <span className="academy-hint">Drag and drop your image here</span>
          <input ref={input} hidden type="file" accept={ACADEMY_MEDIA_ACCEPT} data-testid="lesson-photo-input" onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void upload(file);
          }} />
          {progress !== null ? (
            <div className="academy-upload-progress" role="status">
              <progress max={100} value={progress} /> Uploading… {progress}%
            </div>
          ) : (
            <div className="academy-actions">
              <button type="button" className="academy-outline-btn" onClick={() => input.current?.click()}>
                <Upload size={15} /> Upload photo
              </button>
              <button type="button" className="academy-outline-btn" onClick={() => setPickerOpen(true)}>
                <Images size={15} /> Choose from Media Library
              </button>
            </div>
          )}
          <small className="academy-hint">{ACADEMY_MEDIA_FORMATS}</small>
        </div>
      )}
      {failed ? (
        <div className="academy-actions" role="alert">
          <p className="academy-error">{failed.message}</p>
          <button type="button" className="academy-link" onClick={() => void upload(failed.file)}>Try again</button>
        </div>
      ) : null}
      {error ? <p className="academy-error" role="alert">{error}</p> : null}
      {pickerOpen ? <AcademyMediaPicker currentId={value.mediaId} onClose={() => setPickerOpen(false)} onSelect={choose} /> : null}
    </div>
  );
}
