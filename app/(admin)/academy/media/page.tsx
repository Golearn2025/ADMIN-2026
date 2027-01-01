"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { LayoutGrid, List, Search } from "lucide-react";
import { apiFetch } from "@/lib/api/apiClient";
import { ACADEMY_MEDIA_CATEGORIES } from "@/lib/academy/media-library/categories";
import type { AcademyMediaListItem } from "@/lib/academy/media-library/types";
import { AcademyMediaAspectPreviews, AcademyMediaFrame } from "@/components/academy/admin/AcademyMediaFrame";

type UploadState = {
  name: string;
  status: "uploading" | "done" | "error";
  error?: string;
  file?: File;
};

export default function AcademyMediaLibraryPage() {
  const [items, setItems] = useState<AcademyMediaListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [selected, setSelected] = useState<string[]>([]);
  const [active, setActive] = useState<AcademyMediaListItem | null>(null);
  const [uploads, setUploads] = useState<UploadState[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (category) params.set("category", category);
    if (showArchived) params.set("archived", "1");
    apiFetch(`/api/admin/academy/media?${params}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Unable to load the media library.");
        setItems(body.items ?? []);
        setError(null);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [category, query, showArchived]);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => items, [items]);

  async function uploadFiles(files: File[]) {
    if (!files.length) return;
    setUploads(files.map((file) => ({ name: file.name, status: "uploading", file })));
    const form = new FormData();
    files.forEach((file) => form.append("files", file));
    if (category) form.append("category", category);
    try {
      const response = await fetch("/api/admin/academy/media", { method: "POST", body: form });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Upload failed.");
      setUploads(files.map((file) => ({ name: file.name, status: "done", file })));
      load();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Upload failed.";
      setUploads(files.map((file) => ({ name: file.name, status: "error", error: message, file })));
    }
  }

  async function retryFailed() {
    const files = uploads.filter((item) => item.status === "error" && item.file).map((item) => item.file!) ;
    await uploadFiles(files);
  }

  async function saveDetails() {
    if (!active || active.source !== "local") return;
    const response = await apiFetch(`/api/admin/academy/media/${active.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        alt: active.alt,
        caption: active.caption,
        category: active.category,
        focalPoint: active.focalPoint,
      }),
    });
    const body = await response.json();
    if (!response.ok) {
      setError(body.error || "Unable to save photograph details.");
      return;
    }
    setActive(body.item);
    load();
  }

  async function archiveSelected() {
    for (const id of selected) {
      const item = items.find((entry) => entry.id === id);
      if (!item || item.source !== "local") continue;
      await apiFetch(`/api/admin/academy/media/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: item.status === "archived" ? "ready" : "archived" }),
      });
    }
    setSelected([]);
    load();
  }

  async function replaceActive(file: File) {
    if (!active || active.source !== "local") return;
    const form = new FormData();
    form.append("file", file);
    const response = await fetch(`/api/admin/academy/media/${active.id}/replace`, { method: "POST", body: form });
    const body = await response.json();
    if (!response.ok) {
      setError(body.error || "Unable to replace the photograph.");
      return;
    }
    setActive(body.item);
    load();
  }

  return (
    <div className="academy-page">
      <div className="academy-page-head">
        <div>
          <h1 className="academy-studio-title">Media Library</h1>
          <p className="academy-studio-lead">Photographs stay organisation-scoped. Original files are preserved. Framing never rewrites the original.</p>
        </div>
        <label className="academy-primary-btn">
          Upload
          <input
            className="sr-only"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
            multiple
            onChange={(event) => uploadFiles(Array.from(event.target.files ?? []))}
          />
        </label>
      </div>
      <div
        className={`academy-media-drop academy-studio-card ${dragOver ? "is-over" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragOver(false);
          uploadFiles(Array.from(event.dataTransfer.files ?? []));
        }}
      >
        Drop JPEG, PNG, WebP or HEIC photographs here.
      </div>
      {uploads.length ? (
        <div className="academy-studio-card p-4">
          {uploads.map((item) => (
            <p key={item.name} className="text-sm">
              {item.name}: {item.status === "uploading" ? "Uploading…" : item.status === "done" ? "Ready" : item.error}
            </p>
          ))}
          {uploads.some((item) => item.status === "error") ? (
            <button type="button" className="academy-outline-btn mt-2" onClick={retryFailed}>
              Retry failed uploads
            </button>
          ) : null}
        </div>
      ) : null}
      <div className="academy-catalogue-toolbar">
        <label className="academy-search">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#716e68]" size={16} />
          <input
            className="h-11 w-full rounded-xl border bg-white pl-9 pr-3 text-sm"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search photographs"
          />
        </label>
        <select className="h-11 rounded-xl border bg-white px-3 text-sm" value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="">All categories</option>
          {ACADEMY_MEDIA_CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <button type="button" className="academy-icon-btn" data-active={view === "grid" ? "true" : "false"} onClick={() => setView("grid")} aria-label="Grid view">
          <LayoutGrid size={16} />
        </button>
        <button type="button" className="academy-icon-btn" data-active={view === "list" ? "true" : "false"} onClick={() => setView("list")} aria-label="List view">
          <List size={16} />
        </button>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} />
          Show archived
        </label>
        {selected.length ? (
          <button type="button" className="academy-outline-btn" onClick={archiveSelected}>
            Archive selected
          </button>
        ) : null}
      </div>
      {error ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm text-destructive">{error}</p>
          <button type="button" className="academy-outline-btn" onClick={load}>
            Retry
          </button>
        </div>
      ) : null}
      {loading ? <p className="academy-studio-muted text-sm">Loading media library…</p> : null}
      {!loading && visible.length === 0 ? (
        <div className="academy-studio-card academy-empty-card">
          <p className="font-semibold">No photographs in this view</p>
          <p className="academy-studio-muted text-sm">Upload a photograph or clear the filters. Presentation photographs remain available for authoring.</p>
        </div>
      ) : null}
      <div className={view === "grid" ? "academy-media-grid" : "academy-list"}>
        {visible.map((item) => (
          <article key={item.id} className={`academy-studio-card ${view === "list" ? "academy-list-row" : "academy-media-card"}`}>
            <label className="academy-media-select">
              <input
                type="checkbox"
                checked={selected.includes(item.id)}
                onChange={(event) =>
                  setSelected((current) => (event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id)))
                }
              />
            </label>
            <button type="button" className="academy-media-open" onClick={() => setActive(item)}>
              <AcademyMediaFrame src={item.thumbUrl} alt={item.alt} objectPosition={item.objectPosition} />
              <div className="p-3 text-left">
                <p className="font-semibold">{item.alt}</p>
                <p className="academy-studio-muted text-sm">
                  {item.category} · {item.width}×{item.height} · {item.source}
                </p>
              </div>
            </button>
          </article>
        ))}
      </div>
      {active ? (
        <aside className="academy-media-drawer academy-studio-card">
          <div className="academy-page-head">
            <h2 className="text-xl">Photograph details</h2>
            <button type="button" className="academy-outline-btn" onClick={() => setActive(null)}>
              Close
            </button>
          </div>
          <AcademyMediaFrame src={active.displayUrl} alt={active.alt} objectPosition={active.objectPosition} />
          <AcademyMediaAspectPreviews src={active.displayUrl} alt={active.alt} objectPosition={active.objectPosition} />
          <label className="block text-sm">
            Alt text
            <input className="mt-1 h-10 w-full rounded-md border px-3" value={active.alt} onChange={(event) => setActive({ ...active, alt: event.target.value })} />
          </label>
          <label className="block text-sm">
            Caption
            <input className="mt-1 h-10 w-full rounded-md border px-3" value={active.caption} onChange={(event) => setActive({ ...active, caption: event.target.value })} />
          </label>
          <label className="block text-sm">
            Category
            <select className="mt-1 h-10 w-full rounded-md border px-3" value={active.category} onChange={(event) => setActive({ ...active, category: event.target.value as AcademyMediaListItem["category"] })}>
              {ACADEMY_MEDIA_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            Horizontal focus
            <input
              type="range"
              min={0}
              max={100}
              value={active.focalPoint.x}
              onChange={(event) =>
                setActive({
                  ...active,
                  focalPoint: { ...active.focalPoint, x: Number(event.target.value) },
                  objectPosition: `${event.target.value}% ${active.focalPoint.y}%`,
                })
              }
            />
          </label>
          <label className="block text-sm">
            Vertical focus
            <input
              type="range"
              min={0}
              max={100}
              value={active.focalPoint.y}
              onChange={(event) =>
                setActive({
                  ...active,
                  focalPoint: { ...active.focalPoint, y: Number(event.target.value) },
                  objectPosition: `${active.focalPoint.x}% ${event.target.value}%`,
                })
              }
            />
          </label>
          <p className="academy-studio-muted text-sm">
            {active.width}×{active.height} · {active.mimeType} · {Math.round(active.byteSize / 1024)} KB
          </p>
          <p className="text-sm">
            Used on {active.usage.courseCovers.length} covers and {active.usage.lessons.length} lessons.
          </p>
          {active.source === "local" ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" className="academy-primary-btn" onClick={saveDetails}>
                Save details
              </button>
              <label className="academy-outline-btn">
                Replace
                <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" onChange={(event) => event.target.files?.[0] && replaceActive(event.target.files[0])} />
              </label>
            </div>
          ) : (
            <p className="academy-studio-muted text-sm">Presentation photographs stay read-only until private Storage is approved.</p>
          )}
        </aside>
      ) : null}
    </div>
  );
}
