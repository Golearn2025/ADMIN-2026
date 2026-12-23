import { formatUkStamp } from "@/lib/trip-replay/format";
import type { TripReplayPin } from "@/lib/trip-replay/types";

export function TripReplayPinList({ pins }: { pins: TripReplayPin[] }) {
  if (!pins.length) {
    return (
      <div className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
        No pins yet. The trail starts when the driver phone sends GPS.
      </div>
    );
  }

  return (
    <div className="max-h-[70vh] overflow-y-auto rounded-xl border border-border bg-card">
      <div className="border-b border-border px-4 py-3 text-xs font-medium text-muted-foreground">
        Pins ({pins.length})
      </div>
      <ul className="divide-y divide-border">
        {pins.map((pin, index) => (
          <li key={pin.id} className="px-4 py-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-foreground">
                {index + 1}. {pin.source === "status" ? pin.trip_status || "Status" : "GPS"}
              </span>
              <span className="text-muted-foreground">{formatUkStamp(pin.recorded_at)}</span>
            </div>
            {pin.place_label ? (
              <div className="mt-0.5 text-[11px] text-foreground">{pin.place_label}</div>
            ) : null}
            <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
              {pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
