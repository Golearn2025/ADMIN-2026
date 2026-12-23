import { encodePolyline } from "@/lib/maps/encode-polyline";
import type { TripReplayPin, TripReplayTrip } from "./types";

const MAX_OVERLAY_CHARS = 2000;

function mapboxToken(): string | null {
  return process.env.MAPBOX_ACCESS_TOKEN || process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN || null;
}

function samplePins(pins: TripReplayPin[], max: number): TripReplayPin[] {
  if (pins.length <= max) return pins;
  const sampled: TripReplayPin[] = [];
  const lastIndex = pins.length - 1;
  for (let i = 0; i < max - 1; i += 1) {
    const index = Math.round((i * lastIndex) / (max - 1));
    const pin = pins[index];
    if (sampled[sampled.length - 1]?.id !== pin.id) sampled.push(pin);
  }
  const last = pins[lastIndex];
  if (sampled[sampled.length - 1]?.id !== last.id) sampled.push(last);
  return sampled;
}

function collectBounds(trip: TripReplayTrip, pins: TripReplayPin[]) {
  const points = [
    ...pins.map((pin) => ({ lat: pin.lat, lng: pin.lng })),
    trip.pickup_lat != null && trip.pickup_lng != null
      ? { lat: trip.pickup_lat, lng: trip.pickup_lng }
      : null,
    trip.dropoff_lat != null && trip.dropoff_lng != null
      ? { lat: trip.dropoff_lat, lng: trip.dropoff_lng }
      : null,
  ].filter((point): point is { lat: number; lng: number } => Boolean(point));

  if (!points.length) return null;

  let minLat = points[0].lat;
  let maxLat = points[0].lat;
  let minLng = points[0].lng;
  let maxLng = points[0].lng;
  for (const point of points) {
    minLat = Math.min(minLat, point.lat);
    maxLat = Math.max(maxLat, point.lat);
    minLng = Math.min(minLng, point.lng);
    maxLng = Math.max(maxLng, point.lng);
  }

  const latPad = Math.max((maxLat - minLat) * 0.12, 0.02);
  const lngPad = Math.max((maxLng - minLng) * 0.12, 0.02);
  return `[${(minLng - lngPad).toFixed(5)},${(minLat - latPad).toFixed(5)},${(maxLng + lngPad).toFixed(5)},${(maxLat + latPad).toFixed(5)}]`;
}

function buildOverlays(trip: TripReplayTrip, pins: TripReplayPin[]): string[] {
  const overlays: string[] = [];
  let maxPoints = Math.min(pins.length, 80);

  while (maxPoints >= 2) {
    const pathPins = samplePins(pins, maxPoints);
    const encoded = encodeURIComponent(encodePolyline(pathPins));
    const pathOverlay = `path-4+c9a227-0.9(${encoded})`;
    const next = [pathOverlay];
    if (trip.pickup_lng != null && trip.pickup_lat != null) {
      next.push(`pin-s-a+16a34a(${trip.pickup_lng},${trip.pickup_lat})`);
    }
    if (trip.dropoff_lng != null && trip.dropoff_lat != null) {
      next.push(`pin-s-b+dc2626(${trip.dropoff_lng},${trip.dropoff_lat})`);
    }
    if (next.join(",").length <= MAX_OVERLAY_CHARS) return next;
    maxPoints = Math.floor(maxPoints / 2);
  }

  if (trip.pickup_lng != null && trip.pickup_lat != null) {
    overlays.push(`pin-s-a+16a34a(${trip.pickup_lng},${trip.pickup_lat})`);
  }
  if (trip.dropoff_lng != null && trip.dropoff_lat != null) {
    overlays.push(`pin-s-b+dc2626(${trip.dropoff_lng},${trip.dropoff_lat})`);
  }
  return overlays;
}

export async function fetchTripStaticMap(
  trip: TripReplayTrip,
  pins: TripReplayPin[]
): Promise<Buffer | null> {
  const token = mapboxToken();
  if (!token) return null;

  const overlays = buildOverlays(trip, pins);
  const bbox = collectBounds(trip, pins);
  if (!overlays.length || !bbox) return null;

  const url =
    `https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/` +
    `${overlays.join(",")}/${bbox}/900x480?padding=36&access_token=${token}`;

  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return null;
    return Buffer.from(await response.arrayBuffer());
  } catch {
    return null;
  }
}
