"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api/apiClient";
import { ACADEMY_MEDIA_MAX_BYTES } from "@/lib/academy/media-library/framing";
import { defaultCategories, type AcademyMediaCategoryRecord } from "@/lib/academy/media-library/categories";
import type { AcademyMediaListItem } from "@/lib/academy/media-library/types";

export function checkMediaFile(file: File): string | null {
  if (file.size > ACADEMY_MEDIA_MAX_BYTES) return "Photographs must be 10 MB or smaller.";
  if (!/^image\/(jpeg|jpg|png|webp|heic|heif)$/i.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
    return "Use a JPEG, PNG, WebP or HEIC photograph.";
  }
  return null;
}

// crypto.randomUUID is unavailable on plain-HTTP LAN addresses.
function newUploadKey() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// The same file keeps its key until it succeeds, so retries never create duplicates.
const uploadKeys = new WeakMap<File, Record<string, string>>();

class UploadError extends Error {
  constructor(message: string, readonly retryable: boolean) {
    super(message);
  }
}

function sendUpload(url: string, form: FormData, onProgress?: (n: number) => void): Promise<AcademyMediaListItem> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", url);
    request.timeout = 120_000;
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    request.onerror = request.ontimeout = () => reject(new UploadError("The upload was interrupted. Please try again.", true));
    request.onload = () => {
      let body: { error?: string; item?: AcademyMediaListItem; items?: AcademyMediaListItem[] } = {};
      try {
        body = JSON.parse(request.responseText);
      } catch {
        body = {};
      }
      const item = body.item ?? body.items?.[0];
      if (request.status >= 200 && request.status < 300 && item) resolve(item);
      else {
        const error = new UploadError(body.error || "The photograph could not be uploaded. Please try again.", request.status === 0 || request.status >= 500);
        if (request.status === 410) error.name = "Expired";
        reject(error);
      }
    };
    request.send(form);
  });
}

/** Uploads one file with progress and automatic retries. */
export async function uploadMediaFile(
  url: string,
  file: File,
  options: { category?: string; onProgress?: (percent: number) => void } = {}
): Promise<AcademyMediaListItem> {
  const problem = checkMediaFile(file);
  if (problem) throw new Error(problem);
  const keys = uploadKeys.get(file) ?? {};
  uploadKeys.set(file, keys);
  keys[url] ??= newUploadKey();
  const form = new FormData();
  form.append("file", file);
  form.append("uploadKey", keys[url]);
  if (options.category) form.append("category", options.category);
  for (let attempt = 1; ; attempt++) {
    try {
      const item = await sendUpload(url, form, options.onProgress);
      delete keys[url];
      return item;
    } catch (error) {
      if ((error as Error).name === "Expired") delete keys[url];
      if (!(error as UploadError).retryable || attempt >= 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 800));
    }
  }
}

export async function saveMediaCategory(id: string | null, body: { name?: string; archived?: boolean }): Promise<AcademyMediaCategoryRecord> {
  const response = await apiFetch(`/api/admin/academy/media/categories${id ? `/${encodeURIComponent(id)}` : ""}`, {
    method: id ? "PATCH" : "POST",
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "The category could not be saved.");
  return result.category;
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
  const [categories, setCategories] = useState<AcademyMediaCategoryRecord[]>(defaultCategories);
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
      if (body.categories) setCategories(body.categories);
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

  return { items, categories, loading, error, storageReady, reload };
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
