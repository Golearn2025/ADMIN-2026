"use client";

import { useEffect, useState } from "react";

export function TripReplayReportActions({ bookingId }: { bookingId: string }) {
  const [busy, setBusy] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadLatest() {
      const response = await fetch(`/api/admin/trip-replay/${bookingId}/report`);
      if (!response.ok) return;
      const payload = (await response.json()) as { report?: { downloadUrl?: string } | null };
      if (!cancelled) setDownloadUrl(payload.report?.downloadUrl ?? null);
    }
    void loadLatest();
    return () => {
      cancelled = true;
    };
  }, [bookingId]);

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/trip-replay/${bookingId}/report`, { method: "POST" });
      const payload = (await response.json()) as {
        error?: string;
        report?: { downloadUrl?: string };
      };
      if (!response.ok || !payload.report?.downloadUrl) {
        setError(payload.error || "Unable to generate report");
        return;
      }
      setDownloadUrl(payload.report.downloadUrl);
      window.open(payload.report.downloadUrl, "_blank", "noopener,noreferrer");
    } catch {
      setError("Unable to generate report");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => void generate()}
        disabled={busy}
        className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-60"
      >
        {busy ? "Generating PDF..." : "Generate PDF report"}
      </button>
      {downloadUrl ? (
        <a
          href={downloadUrl}
          target="_blank"
          rel="noreferrer"
          className="rounded-lg border border-border px-3 py-2 text-xs font-medium text-foreground"
        >
          Download latest PDF
        </a>
      ) : null}
      {error ? <span className="text-xs text-destructive">{error}</span> : null}
    </div>
  );
}
