export const MAP_STYLES = {
  dark: { label: "Dark", url: "mapbox://styles/mapbox/dark-v11" },
  streets: { label: "Streets", url: "mapbox://styles/mapbox/streets-v12" },
} as const;

export type MapStyleKey = keyof typeof MAP_STYLES;

export function isMapStyleKey(value: string | null): value is MapStyleKey {
  return value === "dark" || value === "streets";
}
