import { createAdminClient } from "@/lib/supabase/admin";
import { drivingEta, snapDriverToRoad } from "@/lib/maps/mapbox-nav";
import { normalizeHeading } from "@/lib/features/live-map/heading";

export type LiveEtaTarget = "pickup" | "dropoff";

export type LiveEta = {
  target: LiveEtaTarget;
  etaAt: string;
  durationMin: number;
  scheduledAt: string | null;
  deltaMin: number | null;
  label: string;
};

export type LiveOpsDriver = {
  driverId: string;
  lat: number;
  lng: number;
  heading: number | null;
  snappedLat: number;
  snappedLng: number;
  tripStatus: string | null;
  bookingId: string | null;
  bookingReference: string | null;
  placeLabel: string | null;
  eta: LiveEta | null;
};

const PICKUP_STATUSES = new Set(["ASSIGNED", "ACCEPTED", "EN_ROUTE"]);
const DROPOFF_STATUSES = new Set(["ONBOARD", "STARTED", "IN_PROGRESS"]);

type LiveLegRow = {
  id: string;
  booking_id: string;
  assigned_driver_id: string | null;
  status: string | null;
  scheduled_at: string | null;
  scheduled_end_at: string | null;
  pickup_lat: number | string | null;
  pickup_lng: number | string | null;
  dropoff_lat: number | string | null;
  dropoff_lng: number | string | null;
  pickup_address: string | null;
  dropoff_address: string | null;
};

export function shortPlaceLabel(address?: string | null): string | null {
  if (!address?.trim()) return null;
  const value = address.trim();
  const terminal = value.match(/terminal\s*(\d)/i)?.[1];
  if (/heathrow|lhr|tw6/i.test(value)) return terminal ? `Heathrow T${terminal}` : "Heathrow";
  const parts = value.split(",").map((part) => part.trim()).filter(Boolean);
  if (parts.length >= 2 && parts[1].length <= 22) return parts[1];
  return parts[0] ?? value;
}

function formatUkClock(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-GB", {
    timeZone: "Europe/London",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function formatLiveEtaLabel(eta: LiveEta): string {
  const dest = eta.target === "pickup" ? "Pickup" : "Drop-off";
  const clock = `${formatUkClock(eta.etaAt)} UK`;
  if (eta.deltaMin == null) return `${dest} ETA ${clock}`;
  if (eta.deltaMin > 2) return `Late · ${dest} ETA ${clock} · +${eta.deltaMin} min`;
  if (eta.deltaMin < -2) return `${dest} ETA ${clock} · ${Math.abs(eta.deltaMin)} min early`;
  return `${dest} ETA ${clock} · on time`;
}

function asNumber(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

export async function buildLiveOps(): Promise<LiveOpsDriver[]> {
  const admin = createAdminClient();
  if (!admin) return [];

  const { data: drivers, error } = await admin
    .from("admin_live_drivers_v1")
    .select("driver_id, lat, lng, heading, normalized_status");
  if (error || !drivers?.length) return [];

  const driverIds = drivers.map((row) => row.driver_id).filter(Boolean);
  const { data: legsRaw } = await admin
    .from("booking_legs")
    .select(
      "id, booking_id, assigned_driver_id, status, scheduled_at, scheduled_end_at, pickup_lat, pickup_lng, dropoff_lat, dropoff_lng, pickup_address, dropoff_address"
    )
    .in("assigned_driver_id", driverIds)
    .is("deleted_at", null)
    .in("status", [...PICKUP_STATUSES, ...DROPOFF_STATUSES, "ARRIVED"]);
  const legs = (legsRaw ?? []) as LiveLegRow[];

  const bookingIds = [...new Set(legs.map((leg) => leg.booking_id).filter(Boolean))];
  const { data: bookings } = bookingIds.length
    ? await admin.from("bookings").select("id, reference").in("id", bookingIds)
    : { data: [] as Array<{ id: string; reference: string | null }> };

  const referenceById = new Map((bookings ?? []).map((row) => [row.id, row.reference]));
  const legByDriver = new Map<string, LiveLegRow>();
  for (const leg of legs) {
    if (!leg.assigned_driver_id) continue;
    const current = legByDriver.get(leg.assigned_driver_id);
    if (!current) {
      legByDriver.set(leg.assigned_driver_id, leg);
      continue;
    }
    const currentTime = current.scheduled_at ? new Date(current.scheduled_at).getTime() : Infinity;
    const nextTime = leg.scheduled_at ? new Date(leg.scheduled_at).getTime() : Infinity;
    if (nextTime < currentTime) legByDriver.set(leg.assigned_driver_id, leg);
  }

  const results: LiveOpsDriver[] = [];
  for (const driver of drivers) {
    const lat = asNumber(driver.lat);
    const lng = asNumber(driver.lng);
    if (lat == null || lng == null) continue;

    const heading = normalizeHeading(driver.heading);
    const snapped = await snapDriverToRoad({
      driverId: driver.driver_id,
      lat,
      lng,
      heading,
    });

    const leg = legByDriver.get(driver.driver_id);
    const tripStatus = leg?.status ? String(leg.status) : driver.normalized_status ?? null;
    const toPickup = tripStatus ? PICKUP_STATUSES.has(tripStatus) || tripStatus === "ARRIVED" : false;
    const toDropoff = tripStatus ? DROPOFF_STATUSES.has(tripStatus) : false;
    const placeLabel = shortPlaceLabel(
      toDropoff ? leg?.dropoff_address : toPickup ? leg?.pickup_address : null
    );
    let eta: LiveEta | null = null;

    if (leg && tripStatus && tripStatus !== "ARRIVED") {
      const goingToPickup = PICKUP_STATUSES.has(tripStatus);
      const goingToDropoff = DROPOFF_STATUSES.has(tripStatus);
      const toLat = asNumber(goingToPickup ? leg.pickup_lat : goingToDropoff ? leg.dropoff_lat : null);
      const toLng = asNumber(goingToPickup ? leg.pickup_lng : goingToDropoff ? leg.dropoff_lng : null);

      if ((goingToPickup || goingToDropoff) && toLat != null && toLng != null) {
        const route = await drivingEta({
          cacheKey: `${driver.driver_id}:${tripStatus}:${toLat}:${toLng}`,
          fromLat: snapped.lat,
          fromLng: snapped.lng,
          toLat,
          toLng,
        });
        if (route) {
          const etaAt = new Date(Date.now() + route.durationSec * 1000).toISOString();
          const scheduledAt = goingToPickup ? leg.scheduled_at : leg.scheduled_end_at;
          const deltaMin =
            scheduledAt != null
              ? Math.round((new Date(etaAt).getTime() - new Date(scheduledAt).getTime()) / 60000)
              : null;
          const nextEta: LiveEta = {
            target: goingToPickup ? "pickup" : "dropoff",
            etaAt,
            durationMin: Math.max(1, Math.round(route.durationSec / 60)),
            scheduledAt,
            deltaMin,
            label: "",
          };
          nextEta.label = formatLiveEtaLabel(nextEta);
          eta = nextEta;
        }
      }
    }

    results.push({
      driverId: driver.driver_id,
      lat,
      lng,
      heading,
      snappedLat: snapped.lat,
      snappedLng: snapped.lng,
      tripStatus,
      bookingId: leg?.booking_id ?? null,
      bookingReference: leg?.booking_id ? referenceById.get(leg.booking_id) ?? null : null,
      placeLabel,
      eta,
    });
  }

  return results;
}

export async function attachLiveEtaToBookings<T extends { id: string; assigned_driver_id?: string | null }>(
  rows: T[]
): Promise<Array<T & { live_eta_label?: string | null; live_eta_delta_min?: number | null }>> {
  const ops = await buildLiveOps();
  const byBooking = new Map(
    ops.filter((row) => row.bookingId && row.eta).map((row) => [row.bookingId as string, row.eta as LiveEta])
  );

  return rows.map((row) => {
    const eta = byBooking.get(row.id);
    return {
      ...row,
      live_eta_label: eta?.label ?? null,
      live_eta_delta_min: eta?.deltaMin ?? null,
    };
  });
}
