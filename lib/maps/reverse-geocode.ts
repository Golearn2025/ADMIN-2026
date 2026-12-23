const geocodeCache = new Map<string, string | null>();

function mapboxToken(): string | null {
  return process.env.MAPBOX_ACCESS_TOKEN || process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN || null;
}

function cacheKey(lat: number, lng: number): string {
  return `${lat.toFixed(4)},${lng.toFixed(4)}`;
}

function shortStreet(placeName: string): string {
  return placeName
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 3)
    .join(", ");
}

export async function reverseGeocodeStreet(lat: number, lng: number): Promise<string | null> {
  const key = cacheKey(lat, lng);
  if (geocodeCache.has(key)) return geocodeCache.get(key) ?? null;

  const token = mapboxToken();
  if (!token) return null;

  try {
    const url =
      `https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json` +
      `?types=address,poi,neighborhood,locality,place&limit=1&access_token=${token}`;
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) {
      geocodeCache.set(key, null);
      return null;
    }
    const payload = (await response.json()) as { features?: Array<{ place_name?: string; text?: string }> };
    const feature = payload.features?.[0];
    const label = feature?.place_name ? shortStreet(feature.place_name) : feature?.text ?? null;
    geocodeCache.set(key, label);
    return label;
  } catch {
    geocodeCache.set(key, null);
    return null;
  }
}
