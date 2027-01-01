"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api/apiClient";
import { ACADEMY_MEDIA_MAX_BYTES } from "@/lib/academy/media-library/framing";
import type { AcademyMediaListItem } from "@/lib/academy/media-library/types";

export function checkMediaFile(file: File): string | null {
  if (file.size > ACADEMY_MEDIA_MAX_BYTES) return "Photographs must be 12 MB or smaller.";
  if (!/^image\/(jpeg|jpg|png|webp|heic|heif)$/i.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
    return "Use a JPEG, PNG, WebP or HEIC photograph.";
  }
  return null;
}

/** Uploads one file and reports progress. Uses XHR because fetch cannot report upload progress. */
export function uploadMediaFile(
  url: string,
  file: File,
  options: { category?: string; onProgress?: (percent: number) => void } = {}
): Promise<AcademyMediaListItem> {
  const problem = checkMediaFile(file);
  if (problem) return Promise.reject(new Error(problem));
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("file", file);
    if (options.category) form.append("category", options.category);
    const request = new XMLHttpRequest();
    request.open("POST", url);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) options.onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    request.onerror = () => reject(new Error("The upload was interrupted. Please try again."));
    request.onload = () => {
      let body: { error?: string; item?: AcademyMediaListItem; items?: AcademyMediaListItem[] } = {};
      try {
        body = JSON.parse(request.responseText);
      } catch {
        body = {};
      }
      const item = body.item ?? body.items?.[0];
      if (request.status >= 200 && request.status < 300 && item) resolve(item);
      else reject(new Error(body.error || "The photograph could not be uploaded. Please try again."));
    };
    request.send(form);
  });
}

export async function patchMedia(id: string, patch: Record<string, unknown>): Promise<AcademyMediaListItem> {
  const response = await apiFetch(`/api/admin/academy/media/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Your changes could not be saved.");
  return body.item;
}

export function useMediaLibrary(enabled: boolean, filters: { query: string; category: string; archived?: boolean }) {
  const [items, setItems] = useState<AcademyMediaListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [storageReady, setStorageReady] = useState(true);
  const latest = useRef(0);
  const { query, category, archived } = filters;

  const reload = useCallback(async () => {
    const ticket = ++latest.current;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (category) params.set("category", category);
    if (archived) params.set("archived", "1");
    try {
      const response = await apiFetch(`/api/admin/academy/media?${params}`);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "The Media Library could not be loaded.");
      if (ticket !== latest.current) return;
      setItems(body.items ?? []);
      setStorageReady(Boolean(body.durableStorageReady));
    } catch (err) {
      if (ticket === latest.current) setError(err instanceof Error ? err.message : "The Media Library could not be loaded.");
    } finally {
      if (ticket === latest.current) setLoading(false);
    }
  }, [archived, category, query]);

  useEffect(() => {
    if (!enabled) return;
    const timer = setTimeout(() => void reload(), query ? 200 : 0);
    return () => clearTimeout(timer);
  }, [enabled, query, reload]);

  return { items, loading, error, storageReady, reload };
}

export function mediaUsageSummary(item: AcademyMediaListItem) {
  const covers = item.usage.courseCovers.length;
  const lessons = item.usage.lessons.length;
  if (!covers && !lessons) return "Not used yet";
  const parts = [];
  if (covers) parts.push(`${covers} course ${covers === 1 ? "cover" : "covers"}`);
  if (lessons) parts.push(`${lessons} ${lessons === 1 ? "lesson" : "lessons"}`);
  return `Used in ${parts.join(" and ")}`;
}

export function mediaSourceLabel(item: AcademyMediaListItem) {
  if (item.status === "archived") return "Archived";
  if (item.source === "presentation") return "Sample";
  if (item.source === "local") return "Temporary upload";
  return null;
}
