"use client";

import { useEffect, useMemo, useState } from "react";
import Map, { Layer, Marker, Source } from "react-map-gl/mapbox";
import "mapbox-gl/dist/mapbox-gl.css";
import { MapStyleToggle } from "@/components/maps/map-style-toggle";
import { isMapStyleKey, MAP_STYLES, type MapStyleKey } from "@/lib/maps/map-styles";
import { TripReplayPinMarker } from "./trip-replay-pin-marker";
import type { TripReplayPin, TripReplayTrip } from "@/lib/trip-replay/types";

const MAP_STYLE_STORAGE_KEY = "trip-replay-map-style";

export function TripReplayMap({ trip, pins }: { trip: TripReplayTrip; pins: TripReplayPin[] }) {
  const [mapStyle, setMapStyle] = useState<MapStyleKey>("streets");
  const line = useMemo(
    () => ({
      type: "Feature" as const,
      properties: {},
      geometry: {
        type: "LineString" as const,
        coordinates: pins.map((pin) => [pin.lng, pin.lat]),
      },
    }),
    [pins]
  );

  useEffect(() => {
    const saved = window.localStorage.getItem(MAP_STYLE_STORAGE_KEY);
    if (isMapStyleKey(saved)) setMapStyle(saved);
  }, []);

  const changeMapStyle = (style: MapStyleKey) => {
    setMapStyle(style);
    window.localStorage.setItem(MAP_STYLE_STORAGE_KEY, style);
  };

  const start = pins[0];
  const centerLng = start?.lng ?? trip.pickup_lng ?? -1.2;
  const centerLat = start?.lat ?? trip.pickup_lat ?? 52.6;

  return (
    <div className="relative h-[70vh] min-h-[360px] overflow-hidden rounded-xl border border-border">
      <Map
        mapboxAccessToken={process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN}
        initialViewState={{ longitude: centerLng, latitude: centerLat, zoom: 11 }}
        style={{ width: "100%", height: "100%" }}
        mapStyle={MAP_STYLES[mapStyle].url}
        attributionControl={false}
      >
        {pins.length > 1 ? (
          <Source id="trip-trail" type="geojson" data={line}>
            <Layer
              id="trip-trail-line"
              type="line"
              paint={{ "line-color": "#D6B25E", "line-width": 3 }}
            />
          </Source>
        ) : null}

        {pins.map((pin, index) => (
          <TripReplayPinMarker key={pin.id} pin={pin} index={index} />
        ))}

        {trip.pickup_lat && trip.pickup_lng ? (
          <Marker longitude={trip.pickup_lng} latitude={trip.pickup_lat} anchor="bottom">
            <div className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">Pickup</div>
          </Marker>
        ) : null}
        {trip.dropoff_lat && trip.dropoff_lng ? (
          <Marker longitude={trip.dropoff_lng} latitude={trip.dropoff_lat} anchor="bottom">
            <div className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">Drop-off</div>
          </Marker>
        ) : null}
      </Map>
      <MapStyleToggle value={mapStyle} onChange={changeMapStyle} />
    </div>
  );
}
