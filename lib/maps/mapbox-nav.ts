import { destinationPoint, normalizeHeading } from "@/lib/features/live-map/heading";

const SNAP_TTL_MS = 2_000;
const ETA_TTL_MS = 20_000;
const TRAIL_LIMIT = 5;
const HOLD_SNAP_METERS = 12;

type CacheEntry<T> = { expiresAt: number; value: T };
type TrailPoint = { lat: number; lng: number; at: number };

const snapCache = new Map<string, CacheEntry<{ lat: number; lng: number; sourceLat: number; sourceLng: number }>>();
const etaCache = new Map<string, CacheEntry<{ durationSec: number; distanceM: number } | null>>();
const trails = new Map<string, TrailPoint[]>();

function mapboxToken(): string | null {
  return process.env.MAPBOX_ACCESS_TOKEN || process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN || null;
}

async function mapboxJson(url: string): Promise<unknown | null> {
  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

function metersBetween(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const lat1 = toRad(aLat);
  const lat2 = toRad(bLat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function rememberTrail(driverId: string, lat: number, lng: number): TrailPoint[] {
  const current = trails.get(driverId) ?? [];
  const last = current[current.length - 1];
  if (!last || metersBetween(last.lat, last.lng, lat, lng) >= 4) {
    current.push({ lat, lng, at: Date.now() });
  }
  const next = current.slice(-TRAIL_LIMIT);
  trails.set(driverId, next);
  return next;
}

export async function snapDriverToRoad(input: {
  driverId: string;
  lat: number;
  lng: number;
  heading: number | null;
}): Promise<{ lat: number; lng: number }> {
  const cached = snapCache.get(input.driverId);
  if (
    cached &&
    cached.expiresAt > Date.now() &&
    metersBetween(cached.value.sourceLat, cached.value.sourceLng, input.lat, input.lng) < 8
  ) {
    return { lat: cached.value.lat, lng: cached.value.lng };
  }

  if (
    cached &&
    metersBetween(cached.value.sourceLat, cached.value.sourceLng, input.lat, input.lng) < HOLD_SNAP_METERS
  ) {
    return { lat: cached.value.lat, lng: cached.value.lng };
  }

  const fallback = { lat: input.lat, lng: input.lng };
  const token = mapboxToken();
  const heading = normalizeHeading(input.heading);
  const trail = rememberTrail(input.driverId, input.lat, input.lng);

  if (!token) {
    snapCache.set(input.driverId, {
      expiresAt: Date.now() + SNAP_TTL_MS,
      value: { ...fallback, sourceLat: input.lat, sourceLng: input.lng },
    });
    return fallback;
  }

  const points =
    trail.length >= 2
      ? trail.map((point) => ({ lat: point.lat, lng: point.lng }))
      : heading == null
        ? [fallback]
        : [destinationPoint(input.lat, input.lng, (heading + 180) % 360, 25), fallback];

  if (points.length < 2) {
    snapCache.set(input.driverId, {
      expiresAt: Date.now() + SNAP_TTL_MS,
      value: { ...fallback, sourceLat: input.lat, sourceLng: input.lng },
    });
    return fallback;
  }

  const coords = points.map((point) => `${point.lng},${point.lat}`).join(";");
  const radiuses = points.map(() => "35").join(";");
  const url =
    `https://api.mapbox.com/matching/v5/mapbox/driving/${coords}` +
    `?geometries=geojson&tidy=true&radiuses=${radiuses}&access_token=${token}`;
  const payload = (await mapboxJson(url)) as {
    tracepoints?: Array<{ location?: [number, number] } | null>;
  } | null;

  const matched = payload?.tracepoints ?? [];
  const last = [...matched].reverse().find((point) => Array.isArray(point?.location));
  const snapped =
    last?.location && last.location.length === 2
      ? { lng: last.location[0], lat: last.location[1] }
      : fallback;

  snapCache.set(input.driverId, {
    expiresAt: Date.now() + SNAP_TTL_MS,
    value: { ...snapped, sourceLat: input.lat, sourceLng: input.lng },
  });
  return snapped;
}

export async function drivingEta(input: {
  cacheKey: string;
  fromLat: number;
  fromLng: number;
  toLat: number;
  toLng: number;
}): Promise<{ durationSec: number; distanceM: number } | null> {
  const cached = etaCache.get(input.cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const token = mapboxToken();
  if (!token) return null;

  const coords = `${input.fromLng},${input.fromLat};${input.toLng},${input.toLat}`;
  const url =
    `https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${coords}` +
    `?overview=false&alternatives=false&access_token=${token}`;
  const payload = (await mapboxJson(url)) as {
    routes?: Array<{ duration?: number; distance?: number }>;
  } | null;
  const route = payload?.routes?.[0];
  const value =
    route && typeof route.duration === "number"
      ? { durationSec: route.duration, distanceM: route.distance ?? 0 }
      : null;

  etaCache.set(input.cacheKey, { expiresAt: Date.now() + ETA_TTL_MS, value });
  return value;
}
