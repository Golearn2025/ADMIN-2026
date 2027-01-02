"use client";

import { AcademyButton, AcademySpinner } from "@/components/academy/AcademySpinner";
import { useRef, useState } from "react";
import Link from "next/link";
import { Archive, Crop, ImagePlus, LayoutGrid, List, RefreshCw, Upload, X } from "lucide-react";
import type { AcademyMediaCategoryRecord } from "@/lib/academy/media-library/categories";
import { ACADEMY_MEDIA_ACCEPT, ACADEMY_MEDIA_FORMATS, focalFromObjectPosition } from "@/lib/academy/media-library/framing";
import type { AcademyMediaListItem } from "@/lib/academy/media-library/types";
import { AcademyFramingControls, AcademyMediaAspectPreviews, AcademyMediaFrame } from "@/components/academy/admin/AcademyMediaFrame";
import { AcademyCategoryManager } from "@/components/academy/admin/AcademyCategoryManager";
import { AcademyMediaFilters } from "@/components/academy/admin/AcademyMediaPicker";
import { mediaSourceLabel, mediaUsageSummary, patchMedia, uploadMediaFile, useMediaLibrary } from "@/components/academy/admin/academy-media-client";
import { Field, newId } from "@/components/academy/admin/lesson-editors";

type UploadState = { id: string; file: File; progress: number; done?: boolean; error?: string };

const message = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

function fileSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function MediaDetails({ item, categories, onClose, onChanged }: { item: AcademyMediaListItem; categories: AcademyMediaCategoryRecord[]; onClose: () => void; onChanged: () => void }) {
  const [saved, setSaved] = useState(item);
  const [form, setForm] = useState(item);
  const [framing, setFraming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ error?: string; ok?: string }>({});
  const input = useRef<HTMLInputElement>(null);
  const stored = Boolean(saved.categoryId);
  const editable = saved.source === "local" || stored;
  const categoryValue = (row: AcademyMediaListItem) => row.categoryId ?? categories.find((c) => c.name === row.category)?.id ?? row.category;
  const dirty = editable && (["alt", "caption", "category", "categoryId", "objectPosition"] as const).some((key) => form[key] !== saved[key]);

  const [replacing, setReplacing] = useState(false);
  async function run(action: () => Promise<AcademyMediaListItem>, ok: string) {
    setBusy(true);
    setStatus({});
    try {
      const next = await action();
      setSaved(next);
      setForm(next);
      setStatus({ ok });
      onChanged();
    } catch (err) {
      setStatus({ error: message(err, "That did not work. Please try again.") });
    } finally {
      setBusy(false);
    }
  }

  const setFramingValue = (objectPosition: string) => setForm({ ...form, objectPosition });

  return (
    <aside className="academy-media-drawer academy-studio-card" aria-label="Photograph details">
      <div className="academy-row">
        <h2 className="text-xl">Photograph details</h2>
        <button type="button" className="academy-icon-btn" aria-label="Close details" onClick={() => (!dirty || window.confirm("You have unsaved changes. Discard them?")) && onClose()}>
          <X size={16} />
        </button>
      </div>
      <AcademyMediaFrame src={saved.displayUrl} alt={form.alt} objectPosition={form.objectPosition} className="academy-media-selected" />
      <p className="academy-hint">{[saved.width ? `${saved.width} × ${saved.height} px` : "", saved.byteSize ? fileSize(saved.byteSize) : ""].filter(Boolean).join(" · ")}</p>
      {editable ? null : (
        <p className="academy-notice">
          {saved.source === "presentation"
            ? "This is a sample photograph. Its details cannot be edited, replaced or archived."
            : "Editing, replacing and archiving stored photographs is temporarily unavailable."}
        </p>
      )}
      {saved.locked ? <p className="academy-notice">This photograph is used in a published course, so its details are fixed. You can still change its category, archive it or upload a replacement.</p> : null}
      {editable ? (
        <fieldset disabled={busy} className="academy-items">
          <fieldset disabled={saved.locked} className="academy-items">
          <Field id="media-alt" label="Description" hint="Describe what the photograph shows. This helps with search and accessibility." value={form.alt} onChange={(alt) => setForm({ ...form, alt })} />
          <Field id="media-caption" label="Notes" tag="Optional" value={form.caption} onChange={(caption) => setForm({ ...form, caption })} />
          </fieldset>
          <div className="academy-field">
            <label className="academy-label" htmlFor="media-category">Category</label>
            <select id="media-category" className="academy-input" value={categoryValue(form)} onChange={(event) => {
                const next = categories.find((c) => c.id === event.target.value);
                if (next) setForm(stored ? { ...form, categoryId: next.id } : { ...form, category: next.name });
              }}>
              {categories.filter((c) => !c.archived || c.id === categoryValue(saved)).map((option) => (
                <option key={option.id} value={option.id}>{option.name}{option.archived ? " (archived)" : ""}</option>
              ))}
            </select>
          </div>
        </fieldset>
      ) : (
        <div>
          <p className="font-semibold">{saved.alt}</p>
          <p className="academy-hint">{[saved.category, saved.caption].filter(Boolean).join(" · ")}</p>
        </div>
      )}
      {editable && !saved.locked ? (
        <button type="button" className="academy-outline-btn w-fit" aria-expanded={framing} onClick={() => setFraming(!framing)}>
          <Crop size={15} /> {framing ? "Hide framing" : "Adjust framing"}
        </button>
      ) : null}
      {framing ? (
        <AcademyFramingControls src={saved.displayUrl} alt={form.alt} objectPosition={form.objectPosition} onChange={setFramingValue} />
      ) : (
        <AcademyMediaAspectPreviews src={saved.displayUrl} alt={form.alt} objectPosition={form.objectPosition} />
      )}
      <div className="academy-field">
        <h3 className="academy-label">Where it is used</h3>
        <p className="academy-hint">{mediaUsageSummary(saved)}</p>
        {saved.usage.courseCovers.map((cover) => (
          <Link key={cover.courseId} className="academy-link" href={`/academy/courses/${cover.courseId}`}>Cover: {cover.title}</Link>
        ))}
        {saved.usage.lessons.map((lesson) => (
          <Link key={lesson.lessonId} className="academy-link" href={`/academy/lessons/${lesson.lessonId}`}>Lesson: {lesson.title}</Link>
        ))}
        <p className="academy-hint">
          {saved.durable ? "To use this photograph, open a lesson and select Choose from Media Library." : "You can preview this photograph in a lesson. Saving it to a course will be available soon."}
        </p>
      </div>
      {status.error ? <p className="academy-error" role="alert">{status.error}</p> : null}
      {status.ok ? <p className="academy-hint" role="status">{status.ok}</p> : null}
      {editable ? (
        <div className="academy-actions">
          <AcademyButton className="academy-primary-btn" disabled={busy || !dirty || !form.alt.trim()} onClick={() => run(() => patchMedia(saved.id, saved.locked ? { categoryId: form.categoryId } : { alt: form.alt, caption: form.caption, ...(stored ? { categoryId: form.categoryId } : { category: form.category }), focalPoint: focalFromObjectPosition(form.objectPosition) }), "Changes saved.")}>
            Save changes
          </AcademyButton>
          <input ref={input} hidden type="file" accept={ACADEMY_MEDIA_ACCEPT} onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) { setReplacing(true); void run(() => uploadMediaFile(`/api/admin/academy/media/${saved.id}/replace`, file), stored ? "Replacement uploaded. Existing lessons keep the previous photograph." : "Photograph replaced.").then(() => { setReplacing(false); setFraming(false); }); }
          }} />
          <AcademyButton loading={replacing} className="academy-outline-btn" disabled={busy || dirty} onClick={() => input.current?.click()}>
            <RefreshCw size={15} /> Replace
          </AcademyButton>
          <AcademyButton className="academy-ghost-btn" disabled={busy || dirty} onClick={() => {
            const archive = saved.status !== "archived";
            run(() => patchMedia(saved.id, { status: archive ? "archived" : "ready" }), archive ? "Photograph archived." : "Photograph restored.");
          }}>
            <Archive size={15} /> {saved.status === "archived" ? "Restore" : "Archive"}
          </AcademyButton>
          {stored ? <a className="academy-link" href={saved.originalUrl}>Download original</a> : null}
          {stored ? <p className="academy-hint">Replacing or archiving keeps this photograph in the lessons that already use it.</p> : null}
          {dirty ? <p className="academy-hint">Save your changes before replacing or archiving.</p> : null}
        </div>
      ) : null}
    </aside>
  );
}

export default function AcademyMediaLibraryPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [archived, setArchived] = useState(false);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [active, setActive] = useState<AcademyMediaListItem | null>(null);
  const [uploads, setUploads] = useState<UploadState[]>([]);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [managing, setManaging] = useState(false);
  const { items, categories, loading, error, storageReady, reload } = useMediaLibrary(true, { query, category, archived });
  const target = categories.find((c) => c.id === category && !c.archived);

  const mark = (id: string, patch: Partial<UploadState>) => setUploads((rows) => rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));

  async function send(rows: UploadState[]) {
    for (const row of rows) {
      mark(row.id, { progress: 0, error: undefined });
      try {
        await uploadMediaFile("/api/admin/academy/media", row.file, { category: target?.id, onProgress: (progress) => mark(row.id, { progress }) });
        mark(row.id, { done: true });
      } catch (err) {
        mark(row.id, { error: message(err, "The upload failed.") });
      }
    }
    await reload();
  }

  function upload(files: File[]) {
    if (!files.length) return;
    const rows = files.map((file) => ({ id: newId("upload"), file, progress: 0 }));
    setUploads((current) => [...current.filter((row) => !row.done), ...rows]);
    void send(rows);
  }

  const failed = uploads.filter((row) => row.error);
  const uploading = uploads.some((row) => !row.done && !row.error);

  return (
    <div className="academy-page">
      <div className="academy-page-head">
        <div>
          <h1 className="academy-studio-title">Media Library</h1>
          <p className="academy-studio-lead">Keep your photographs in one place and reuse them across courses and lessons.</p>
        </div>
      </div>
      {!storageReady ? (
        <p className="academy-notice">
          <strong>Preview only for now.</strong> You can browse, upload and try photographs in lessons. Uploads are temporary, and saving photographs to courses will be available soon.
        </p>
      ) : null}
      <div
        className="academy-dropzone academy-dropzone-wide"
        data-over={over ? "true" : "false"}
        onDragOver={(event) => { event.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => { event.preventDefault(); setOver(false); upload(Array.from(event.dataTransfer.files ?? [])); }}
      >
        <ImagePlus size={26} strokeWidth={1.6} aria-hidden="true" />
        <span className="academy-field flex-1">
          <strong>Drag and drop your images here</strong>
          <small className="academy-hint">{ACADEMY_MEDIA_FORMATS}. Added to {target?.name ?? categories.find((c) => c.isDefault)?.name ?? "General"}.</small>
        </span>
        <input ref={input} hidden multiple type="file" accept={ACADEMY_MEDIA_ACCEPT} onChange={(event) => { upload(Array.from(event.target.files ?? [])); event.target.value = ""; }} />
        <AcademyButton loading={uploading} className="academy-primary-btn" onClick={() => input.current?.click()}>
          <Upload size={16} /> Upload photos
        </AcademyButton>
      </div>
      {uploads.length ? (
        <div className="academy-studio-card academy-items p-4" role="status">
          {uploads.map((row) => (
            <p key={row.id} className={row.error ? "academy-error" : "academy-upload-status text-sm"}>
              {row.done || row.error ? null : <AcademySpinner />}
              {row.file.name}: {row.error ?? (row.done ? "Uploaded" : `Uploading… ${row.progress}%`)}
            </p>
          ))}
          <div className="academy-actions">
            {failed.length ? <AcademyButton className="academy-outline-btn" onClick={() => send(failed)}>Retry failed uploads</AcademyButton> : null}
            {uploads.every((row) => row.done || row.error) ? <button type="button" className="academy-ghost-btn" onClick={() => setUploads([])}>Dismiss</button> : null}
          </div>
        </div>
      ) : null}
      <AcademyMediaFilters query={query} category={category} categories={categories} onQuery={setQuery} onCategory={setCategory}>
        <label className="academy-check">
          <input type="checkbox" checked={archived} onChange={(event) => setArchived(event.target.checked)} />
          Show archived
        </label>
        <button type="button" className="academy-outline-btn" aria-expanded={managing} onClick={() => setManaging(!managing)}>{managing ? "Close categories" : "Manage categories"}</button>
        <button type="button" className="academy-icon-btn" data-active={view === "grid" ? "true" : "false"} onClick={() => setView("grid")} aria-label="Grid view"><LayoutGrid size={16} /></button>
        <button type="button" className="academy-icon-btn" data-active={view === "list" ? "true" : "false"} onClick={() => setView("list")} aria-label="List view"><List size={16} /></button>
      </AcademyMediaFilters>
      {managing ? <AcademyCategoryManager categories={categories} onChanged={() => { setActive(null); return reload(); }} /> : null}
      {error ? (
        <div className="academy-actions">
          <p className="academy-error" role="alert">{error}</p>
          <AcademyButton className="academy-outline-btn" onClick={() => reload()}>Retry</AcademyButton>
        </div>
      ) : loading && !items.length ? (
        <p className="academy-hint">Loading photographs…</p>
      ) : !items.length ? (
        <div className="academy-studio-card academy-empty-card">
          <p className="font-semibold">No photographs found</p>
          <p className="academy-hint">Try another search or category, or upload a new photograph.</p>
        </div>
      ) : null}
      <div className="academy-media-layout" data-open={active ? "true" : "false"}>
        <div className={view === "grid" ? "academy-media-grid" : "academy-media-list"}>
          {items.map((item) => {
            const badge = mediaSourceLabel(item);
            return (
              <button key={item.id} type="button" className="academy-media-card" aria-pressed={active?.id === item.id} onClick={() => setActive(item)}>
                <AcademyMediaFrame src={item.thumbUrl} alt="" objectPosition={item.objectPosition}>
                  {badge ? <span className="academy-media-badge">{badge}</span> : null}
                </AcademyMediaFrame>
                <span className="academy-media-meta">
                  <strong>{item.alt}</strong>
                  <small>{item.category} · {mediaUsageSummary(item)}</small>
                </span>
              </button>
            );
          })}
        </div>
        {active ? <MediaDetails key={active.id} item={active} categories={categories} onClose={() => setActive(null)} onChanged={() => void reload()} /> : null}
      </div>
    </div>
  );
}
