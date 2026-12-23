"use client";

import { MAP_STYLES, type MapStyleKey } from "@/lib/maps/map-styles";

export function MapStyleToggle({
  value,
  onChange,
}: {
  value: MapStyleKey;
  onChange: (style: MapStyleKey) => void;
}) {
  return (
    <div className="absolute right-3 top-3 z-10 flex overflow-hidden rounded-lg border border-border bg-card/90 shadow-lg backdrop-blur">
      {(Object.keys(MAP_STYLES) as MapStyleKey[]).map((key) => (
        <button
          key={key}
          type="button"
          onClick={() => onChange(key)}
          className={`px-3 py-1.5 text-xs font-medium transition-colors ${
            value === key
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {MAP_STYLES[key].label}
        </button>
      ))}
    </div>
  );
}
