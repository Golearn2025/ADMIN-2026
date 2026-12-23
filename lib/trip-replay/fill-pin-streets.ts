import { createAdminClient } from "@/lib/supabase/admin";
import { reverseGeocodeStreet } from "@/lib/maps/reverse-geocode";
import type { TripReplayPin } from "./types";

const CONCURRENCY = 4;

async function mapPool<T>(items: T[], worker: (item: T) => Promise<void>) {
  let index = 0;
  async function run() {
    while (index < items.length) {
      const current = items[index];
      index += 1;
      await worker(current);
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, () => run()));
}

export async function fillMissingPinStreets(
  pins: TripReplayPin[],
  limit = 24
): Promise<TripReplayPin[]> {
  const admin = createAdminClient();
  if (!admin) return pins;

  const missing = pins.filter((pin) => !pin.place_label).slice(0, limit);
  if (!missing.length) return pins;

  const labels = new Map<string, string | null>();
  await mapPool(missing, async (pin) => {
    const label = await reverseGeocodeStreet(pin.lat, pin.lng);
    labels.set(pin.id, label);
    if (label) {
      await admin.from("driver_location_history").update({ place_label: label }).eq("id", pin.id);
    }
  });

  return pins.map((pin) => ({
    ...pin,
    place_label: pin.place_label || labels.get(pin.id) || null,
  }));
}
