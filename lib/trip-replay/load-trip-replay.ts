import { createAdminClient } from "@/lib/supabase/admin";
import { fillMissingPinStreets } from "./fill-pin-streets";
import { asCoord } from "./format";
import type { TripReplayPayload, TripReplayPin, TripReplayTrip } from "./types";

export async function loadTripReplay(bookingId: string): Promise<TripReplayPayload | null> {
  const admin = createAdminClient();
  if (!admin) return null;

  const { data: tripRow, error: tripError } = await admin
    .from("admin_trip_replay_v1")
    .select("*")
    .eq("booking_id", bookingId)
    .order("scheduled_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (tripError || !tripRow) return null;

  const { data: pinRows, error: pinError } = await admin
    .from("admin_trip_trail_v1")
    .select("id, lat, lng, heading, source, trip_status, place_label, recorded_at")
    .eq("booking_id", bookingId)
    .order("recorded_at", { ascending: true });

  if (pinError) return null;

  const trip: TripReplayTrip = {
    booking_id: tripRow.booking_id,
    reference: tripRow.reference,
    booking_status: tripRow.booking_status,
    booking_leg_id: tripRow.booking_leg_id,
    trip_status: String(tripRow.trip_status ?? ""),
    scheduled_at: tripRow.scheduled_at,
    pickup_address: tripRow.pickup_address,
    pickup_lat: asCoord(tripRow.pickup_lat),
    pickup_lng: asCoord(tripRow.pickup_lng),
    dropoff_address: tripRow.dropoff_address,
    dropoff_lat: asCoord(tripRow.dropoff_lat),
    dropoff_lng: asCoord(tripRow.dropoff_lng),
    driver_id: tripRow.driver_id,
    driver_name: tripRow.driver_name,
    plate_number: tripRow.plate_number,
    started_at: tripRow.started_at,
    arrived_at_pickup: tripRow.arrived_at_pickup,
    passenger_onboard_at: tripRow.passenger_onboard_at,
    completed_at: tripRow.completed_at,
    pin_count: Number(tripRow.pin_count ?? 0),
  };

  const pins: TripReplayPin[] = (pinRows ?? [])
    .map((row) => ({
      id: row.id,
      lat: asCoord(row.lat) ?? 0,
      lng: asCoord(row.lng) ?? 0,
      heading: asCoord(row.heading),
      source: row.source,
      trip_status: row.trip_status,
      place_label: row.place_label,
      recorded_at: row.recorded_at,
    }))
    .filter((pin) => pin.lat && pin.lng);

  return { trip, pins: await fillMissingPinStreets(pins) };
}
