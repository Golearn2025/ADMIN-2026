"use client";

import { useEffect, useState } from "react";
import { TripReplayHeader } from "./trip-replay-header";
import { TripReplayMap } from "./trip-replay-map";
import { TripReplayPinList } from "./trip-replay-pin-list";
import { TripReplayReportActions } from "./trip-replay-report-actions";
import type { TripReplayPayload } from "@/lib/trip-replay/types";

export function TripReplayPanel({ bookingId }: { bookingId: string }) {
  const [data, setData] = useState<TripReplayPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch(`/api/admin/trip-replay/${bookingId}`);
        const payload = await response.json();
        if (cancelled) return;
        if (!response.ok) {
          setError(payload.error || "Unable to load trip replay");
          return;
        }
        setData(payload);
        setError(null);
      } catch {
        if (!cancelled) setError("Unable to load trip replay");
      }
    }

    void load();
    const timer = window.setInterval(() => {
      void load();
    }, 10000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [bookingId]);

  if (error) {
    return <div className="p-6 text-sm text-destructive">{error}</div>;
  }
  if (!data) {
    return <div className="p-6 text-sm text-muted-foreground">Loading trip replay...</div>;
  }

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <TripReplayHeader trip={data.trip} />
      <TripReplayReportActions bookingId={bookingId} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <TripReplayMap trip={data.trip} pins={data.pins} />
        <TripReplayPinList pins={data.pins} />
      </div>
    </div>
  );
}
