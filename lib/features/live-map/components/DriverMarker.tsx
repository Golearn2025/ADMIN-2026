"use client";

import { useEffect, useRef, useState } from "react";
import { Marker } from "react-map-gl/mapbox";
import { LiveDriver } from "@/lib/features/live-map/types";
import {
  createDriverMarkerContainer,
  getDriverColor,
  getVehicleScale,
} from "../utils/markerUtils";
import { getLiveDriverStatus } from "../utils/driverStatus";
import { normalizeHeading } from "../heading";

interface DriverMarkerProps {
  driver: LiveDriver;
  onClick?: () => void;
  isSelected?: boolean;
}

function animateValue(from: number, to: number, progress: number) {
  return from + (to - from) * progress;
}

export function DriverMarker({ driver, onClick, isSelected = false }: DriverMarkerProps) {
  const markerRef = useRef<HTMLDivElement | null>(null);
  const lastHeadingRef = useRef(0);
  const frameRef = useRef<number | null>(null);
  const positionRef = useRef<{ lat: number; lng: number } | null>(null);

  const color = getDriverColor(getLiveDriverStatus(driver));
  const vehicles = (driver as { vehicles?: Array<{ license_plate?: string; category?: string }> }).vehicles || [];
  const vehicle = vehicles.find((item) => item?.license_plate) || vehicles[0];
  const vehicleScale = getVehicleScale(vehicle?.category || driver.vehicle_category);
  const licensePlate = vehicle?.license_plate || driver.plate_number;
  const heading = normalizeHeading(driver.heading);
  const rotation = heading ?? lastHeadingRef.current;
  const targetLng = driver.snapped_lng ?? driver.lng;
  const targetLat = driver.snapped_lat ?? driver.lat;
  const [position, setPosition] = useState({ lat: targetLat, lng: targetLng });

  useEffect(() => {
    if (heading != null) lastHeadingRef.current = heading;
  }, [heading]);

  useEffect(() => {
    if (!targetLat || !targetLng) return;
    const from = positionRef.current ?? { lat: targetLat, lng: targetLng };
    if (from.lat === targetLat && from.lng === targetLng) {
      positionRef.current = from;
      setPosition(from);
      return;
    }

    const started = performance.now();
    const duration = 900;
    const step = (now: number) => {
      const progress = Math.min(1, (now - started) / duration);
      const next = {
        lat: animateValue(from.lat, targetLat, progress),
        lng: animateValue(from.lng, targetLng, progress),
      };
      positionRef.current = next;
      setPosition(next);
      if (progress < 1) frameRef.current = window.requestAnimationFrame(step);
    };

    if (frameRef.current) window.cancelAnimationFrame(frameRef.current);
    frameRef.current = window.requestAnimationFrame(step);
    return () => {
      if (frameRef.current) window.cancelAnimationFrame(frameRef.current);
    };
  }, [targetLat, targetLng]);

  useEffect(() => {
    if (!markerRef.current) return;
    const container = createDriverMarkerContainer({
      driverName: `${driver.first_name || ""} ${driver.last_name || ""}`.trim() || "Unknown",
      color,
      rotation,
      vehicleScale: isSelected ? vehicleScale * 1.2 : vehicleScale,
      licensePlate,
    });

    markerRef.current.innerHTML = "";
    markerRef.current.appendChild(container);
    container.addEventListener("click", () => {
      onClick?.();
    });
  }, [
    driver.first_name,
    driver.last_name,
    color,
    rotation,
    vehicleScale,
    licensePlate,
    isSelected,
    onClick,
  ]);

  if (!position.lat || !position.lng) return null;

  return (
    <Marker
      longitude={position.lng}
      latitude={position.lat}
      anchor="center"
      style={{ zIndex: isSelected ? 20 : 1 }}
    >
      <div
        ref={markerRef}
        className={`transition-all duration-300 ${isSelected ? "scale-110" : ""}`}
      />
    </Marker>
  );
}
