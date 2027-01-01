"use client";

import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "@/lib/api/apiClient";
import type { AcademyMediaListItem } from "@/lib/academy/media-library/types";
import { ACADEMY_MEDIA_CATEGORIES } from "@/lib/academy/media-library/categories";
import { AcademyMediaFrame } from "./AcademyMediaFrame";

export function AcademyMediaPicker({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (item: AcademyMediaListItem) => void;
}) {
  const [items, setItems] = useState<AcademyMediaListItem[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (category) params.set("category", category);
    apiFetch(`/api/admin/academy/media?${params}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Unable to load the media library.");
        setItems(body.items ?? []);
        setError(null);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [open, query, category]);

  const visible = useMemo(() => items, [items]);
  if (!open) return null;

  return (
    <div className="academy-media-picker" role="dialog" aria-label="Choose Academy photograph">
      <div className="academy-media-picker-panel academy-studio-card">
        <div className="academy-page-head">
          <h2 className="text-xl">Media Library</h2>
          <button type="button" className="academy-outline-btn" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="academy-catalogue-toolbar">
          <input
            className="h-11 w-full rounded-xl border bg-white px-3 text-sm"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search photographs"
          />
          <select className="h-11 rounded-xl border bg-white px-3 text-sm" value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">All categories</option>
            {ACADEMY_MEDIA_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>
        {loading ? <p className="academy-studio-muted text-sm">Loading photographs…</p> : null}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {!loading && visible.length === 0 ? <p className="academy-studio-muted text-sm">No photographs match this filter.</p> : null}
        <div className="academy-media-grid">
          {visible.map((item) => (
            <button key={item.id} type="button" className="academy-media-card academy-studio-card" onClick={() => onSelect(item)}>
              <AcademyMediaFrame src={item.thumbUrl} alt={item.alt} objectPosition={item.objectPosition} />
              <span>{item.alt}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
