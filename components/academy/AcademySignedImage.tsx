"use client";

import { useEffect, useRef, useState, type ImgHTMLAttributes } from "react";
import { parseStoredMediaUrl } from "@/lib/academy/media-library/framing";

type Variant = "display" | "thumb";
type Entry = { url: string; renewAt: number };

const MARGIN_MS = 60_000;
const cache = new Map<string, Entry>();
const waiting = new Map<string, Array<(entry: Entry | null) => void>>();
let timer: ReturnType<typeof setTimeout> | null = null;

async function flush() {
  timer = null;
  const batch = Array.from(waiting.entries());
  waiting.clear();
  for (const variant of ["display", "thumb"] as Variant[]) {
    const group = batch.filter(([key]) => key.startsWith(`${variant}:`));
    for (let i = 0; i < group.length; i += 50) {
      const chunk = group.slice(i, i + 50);
      let body: { urls?: Record<string, string>; expiresAt?: number } = {};
      try {
        const ids = chunk.map(([key]) => key.split(":")[1]).join(",");
        const response = await fetch(`/api/admin/academy/media/sign?variant=${variant}&ids=${ids}`, { cache: "no-store" });
        if (response.ok) body = await response.json();
      } catch {
        body = {};
      }
      for (const [key, callbacks] of chunk) {
        const url = body.urls?.[key.split(":")[1]];
        // Clamp so a skewed client clock cannot cause a renewal loop.
        const lifetime = Math.min(Math.max((body.expiresAt ?? 0) - Date.now(), 120_000), 300_000);
        const entry = url ? { url, renewAt: Date.now() + lifetime - MARGIN_MS } : null;
        if (entry) cache.set(key, entry);
        callbacks.forEach((done) => done(entry));
      }
    }
  }
}

function requestSigned(key: string, force: boolean): Promise<Entry | null> {
  const hit = cache.get(key);
  if (!force && hit && hit.renewAt > Date.now()) return Promise.resolve(hit);
  return new Promise((resolve) => {
    waiting.set(key, [...(waiting.get(key) ?? []), resolve]);
    timer ??= setTimeout(() => void flush(), 10);
  });
}

/** Keeps a fresh signed URL for a stored photograph. State stays inside this hook. */
export function useSignedMedia(src: string | null | undefined) {
  const parsed = parseStoredMediaUrl(src);
  const key = parsed ? `${parsed.variant}:${parsed.id}` : null;
  const [signed, setSigned] = useState<{ key: string; url: string } | null>(null);
  const renewRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    if (!key) return;
    let active = true;
    let timeout: ReturnType<typeof setTimeout>;
    let renewAt = 0;
    let lastForced = 0;
    const load = async (force = false) => {
      clearTimeout(timeout);
      const entry = await requestSigned(key, force);
      if (!active) return;
      if (entry) {
        renewAt = entry.renewAt;
        setSigned({ key, url: entry.url });
      } else {
        renewAt = Date.now() + 30_000;
        // The stable address redirects to a fresh signed URL on its own.
        setSigned((current) => (current?.key === key ? current : { key, url: src! }));
      }
      timeout = setTimeout(() => void load(), Math.max(renewAt - Date.now(), 5_000));
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && renewAt && Date.now() >= renewAt) void load();
    };
    renewRef.current = () => {
      if (Date.now() - lastForced < 15_000) return;
      lastForced = Date.now();
      void load(true);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    void load();
    return () => {
      active = false;
      clearTimeout(timeout);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [key, src]);

  if (!key) return { src: src ?? undefined, renew: undefined };
  const hit = signed?.key === key ? signed.url : cache.get(key)?.url;
  return { src: hit, renew: () => renewRef.current() };
}

export function AcademySignedImage({ src, alt, ...rest }: Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & { src: string }) {
  const media = useSignedMedia(src);
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...rest} src={media.src} alt={alt ?? ""} onError={media.renew} referrerPolicy={media.renew ? "no-referrer" : undefined} />;
}
