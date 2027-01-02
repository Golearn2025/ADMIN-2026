"use client";

import { AcademyButton } from "@/components/academy/AcademySpinner";
import { useEffect, useRef, useState } from "react";
import { Check, Search, Upload, X } from "lucide-react";
import type { AcademyMediaListItem } from "@/lib/academy/media-library/types";
import type { AcademyMediaCategoryRecord } from "@/lib/academy/media-library/categories";
import { ACADEMY_MEDIA_ACCEPT } from "@/lib/academy/media-library/framing";
import { AcademyMediaFrame } from "./AcademyMediaFrame";
import { mediaSourceLabel, mediaUsageSummary, uploadMediaFile, useMediaLibrary } from "./academy-media-client";

export function AcademyMediaFilters({
  query,
  category,
  categories,
  onQuery,
  onCategory,
  children,
}: {
  query: string;
  category: string;
  categories: AcademyMediaCategoryRecord[];
  onQuery: (value: string) => void;
  onCategory: (value: string) => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="academy-catalogue-toolbar">
      <label className="academy-search">
        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#716e68]" size={16} />
        <input className="academy-input academy-input-search" type="search" aria-label="Search photographs" value={query} onChange={(event) => onQuery(event.target.value)} placeholder="Search photographs" />
      </label>
      <select className="academy-input academy-input-auto" aria-label="Category" value={category} onChange={(event) => onCategory(event.target.value)}>
        <option value="">All categories</option>
        {categories.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}{item.archived ? " (archived)" : ""}
          </option>
        ))}
      </select>
      {children}
    </div>
  );
}

export function AcademyMediaPicker({
  currentId,
  onClose,
  onSelect,
}: {
  currentId?: string;
  onClose: () => void;
  onSelect: (item: AcademyMediaListItem) => void;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [chosen, setChosen] = useState<AcademyMediaListItem | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const { items, categories, loading, error, storageReady, reload } = useMediaLibrary(true, { query, category });

  useEffect(() => {
    // The top layer keeps the dialog centred regardless of page layout containment.
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    panel.current?.focus();
    return () => element?.close();
  }, []);

  async function upload(file: File) {
    setUploadError(null);
    setProgress(0);
    try {
      const item = await uploadMediaFile("/api/admin/academy/media", file, { category: categories.find((c) => c.id === category && !c.archived)?.id, onProgress: setProgress });
      setQuery("");
      setChosen(item);
      await reload();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "The photograph could not be uploaded.");
    } finally {
      setProgress(null);
    }
  }

  return (
    <dialog ref={dialog} className="academy-media-picker" aria-label="Media Library" onCancel={(event) => { event.preventDefault(); onClose(); }} onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="academy-media-picker-panel academy-studio-card" ref={panel} tabIndex={-1}>
        <div className="academy-row">
          <h2 className="text-xl">Media Library</h2>
          <div className="academy-actions">
            <input ref={input} hidden type="file" accept={ACADEMY_MEDIA_ACCEPT} onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void upload(file);
            }} />
            <AcademyButton loading={progress !== null} className="academy-outline-btn" disabled={progress !== null} onClick={() => input.current?.click()}>
              <Upload size={16} /> Upload photo
            </AcademyButton>
            <button type="button" className="academy-icon-btn" onClick={onClose} aria-label="Close Media Library">
              <X size={16} />
            </button>
          </div>
        </div>
        {!storageReady ? <p className="academy-notice">Photographs can be previewed for now. Saving them to courses will be available soon.</p> : null}
        {uploadError ? <p className="academy-error" role="alert">{uploadError}</p> : null}
        <AcademyMediaFilters query={query} category={category} categories={categories.filter((c) => !c.archived)} onQuery={setQuery} onCategory={setCategory} />
        <div className="academy-media-picker-body">
          {error ? (
            <div className="academy-actions">
              <p className="academy-error" role="alert">{error}</p>
              <AcademyButton className="academy-outline-btn" onClick={() => reload()}>Try again</AcademyButton>
            </div>
          ) : loading && items.length === 0 ? (
            <p className="academy-hint">Loading photographs…</p>
          ) : items.length === 0 ? (
            <p className="academy-hint">No photographs found. Try another search or category.</p>
          ) : (
            <div className="academy-media-grid">
              {items.map((item) => {
                const active = chosen ? chosen.id === item.id : currentId === item.id;
                const badge = mediaSourceLabel(item);
                return (
                  <button key={item.id} type="button" className="academy-media-card" aria-pressed={active} onClick={() => setChosen(item)} onDoubleClick={() => onSelect(item)}>
                    <AcademyMediaFrame src={item.thumbUrl} alt="" objectPosition={item.objectPosition}>
                      {badge ? <span className="academy-media-badge">{badge}</span> : null}
                      {active ? <span className="academy-template-check"><Check size={13} /></span> : null}
                    </AcademyMediaFrame>
                    <span className="academy-media-meta">
                      <strong>{item.alt}</strong>
                      <small>{item.category} · {mediaUsageSummary(item)}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <div className="academy-row">
          <a className="academy-link" href="/academy/media" target="_blank" rel="noreferrer">Open full Media Library in a new tab</a>
          <div className="academy-actions">
            <button type="button" className="academy-outline-btn" onClick={onClose}>Cancel</button>
            <button type="button" className="academy-primary-btn" disabled={!chosen} onClick={() => chosen && onSelect(chosen)}>Use this photograph</button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
