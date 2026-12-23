import { formatUkStamp } from "@/lib/trip-replay/format";
import type { TripReplayTrip } from "@/lib/trip-replay/types";

export function TripReplayHeader({ trip }: { trip: TripReplayTrip }) {
  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-sm text-primary">{trip.reference}</p>
          <h1 className="text-xl font-semibold text-foreground">Trip replay</h1>
          <p className="text-sm text-muted-foreground">
            {trip.driver_name || "Unassigned"} · {trip.plate_number || "No plate"} · {trip.trip_status}
          </p>
        </div>
        <div className="text-right text-xs text-muted-foreground">
          <div>Pins: {trip.pin_count}</div>
          <div>Kept 90 days</div>
        </div>
      </div>
      <div className="grid gap-2 text-xs sm:grid-cols-2">
        <p><span className="text-muted-foreground">Pickup:</span> {trip.pickup_address || "—"}</p>
        <p><span className="text-muted-foreground">Drop-off:</span> {trip.dropoff_address || "—"}</p>
        <p><span className="text-muted-foreground">Started:</span> {formatUkStamp(trip.started_at)}</p>
        <p><span className="text-muted-foreground">Arrived:</span> {formatUkStamp(trip.arrived_at_pickup)}</p>
        <p><span className="text-muted-foreground">Onboard:</span> {formatUkStamp(trip.passenger_onboard_at)}</p>
        <p><span className="text-muted-foreground">Scheduled:</span> {formatUkStamp(trip.scheduled_at)}</p>
      </div>
    </div>
  );
}
