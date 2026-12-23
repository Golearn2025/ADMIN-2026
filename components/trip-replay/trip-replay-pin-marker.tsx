"use client";

import { useState } from "react";
import { Marker } from "react-map-gl/mapbox";
import { formatUkStamp } from "@/lib/trip-replay/format";
import type { TripReplayPin } from "@/lib/trip-replay/types";

export function TripReplayPinMarker({ pin, index }: { pin: TripReplayPin; index: number }) {
  const [open, setOpen] = useState(false);
  const isStatus = pin.source === "status";

  return (
    <Marker longitude={pin.lng} latitude={pin.lat} anchor="center" style={{ zIndex: open ? 20 : 2 }}>
      <div
        className="relative flex h-5 w-5 items-center justify-center"
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
      >
        <div
          className={`rounded-full border ${
            isStatus ? "h-3.5 w-3.5 border-primary bg-primary" : "h-2.5 w-2.5 border-primary/70 bg-background"
          }`}
        />
        {open ? (
          <div className="absolute bottom-full left-1/2 z-30 mb-2 w-60 -translate-x-1/2 rounded-lg border border-border bg-card px-3 py-2 text-left shadow-lg">
            <div className="text-xs font-semibold text-foreground">
              Pin {index + 1} · {isStatus ? pin.trip_status || "Status" : "GPS"}
            </div>
            <div className="mt-1 text-[11px] text-muted-foreground">{formatUkStamp(pin.recorded_at)}</div>
            {pin.place_label ? (
              <div className="mt-1 text-[11px] text-foreground">{pin.place_label}</div>
            ) : null}
            <div className="mt-1 font-mono text-[11px] text-muted-foreground">
              {pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}
            </div>
            {pin.heading != null ? (
              <div className="mt-0.5 text-[11px] text-muted-foreground">Heading {Math.round(pin.heading)}°</div>
            ) : null}
            {pin.trip_status ? (
              <div className="mt-0.5 text-[11px] text-primary">{pin.trip_status}</div>
            ) : null}
          </div>
        ) : null}
      </div>
    </Marker>
  );
}
