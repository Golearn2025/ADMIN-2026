"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import { useComplianceRefresh } from "@/lib/compliance/refresh-bus";
import type { Driver, DriverDocument } from "../drivers.types";

// Response from V4 modular API (combines multiple V4 views)
interface DriverFullDetails extends Driver {
  vehicles: any[];
  driver_documents: DriverDocument[];
  vehicle_documents: any[];
}

export function useDriverDetails(driverId: string | null) {
  const [data, setData] = useState<DriverFullDetails | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = useRef(driverId);
  current.current = driverId;
  const loaded = useRef<string | null>(null);

  const fetchDriverDetails = useCallback(async () => {
    if (!driverId) return;
    // Refreshing the same driver keeps the page mounted.
    if (loaded.current !== driverId) setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/drivers/${driverId}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Failed to fetch driver details");
      const result = await response.json();
      if (current.current !== driverId) return;
      loaded.current = driverId;
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
      console.error("Error fetching driver details:", err);
    } finally {
      if (current.current === driverId) setIsLoading(false);
    }
  }, [driverId]);

  useEffect(() => {
    if (!driverId) {
      loaded.current = null;
      setData(null);
      return;
    }
    void fetchDriverDetails();
  }, [driverId, fetchDriverDetails]);

  useComplianceRefresh(() => void fetchDriverDetails(), driverId);

  const vehicleIds = (data?.vehicles || []).map((vehicle) => vehicle.id).join(",");
  useEffect(() => {
    if (!driverId) return;
    const supabase = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void fetchDriverDetails(), 800);
    };
    const channel = supabase
      .channel(`driver-docs-realtime-${driverId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "driver_documents", filter: `driver_id=eq.${driverId}` }, refresh)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "drivers", filter: `id=eq.${driverId}` }, (payload) => {
        setData((prev) => (prev ? { ...prev, ...(payload.new as Driver) } : prev));
      });
    for (const id of vehicleIds.split(",").filter(Boolean)) {
      channel.on("postgres_changes", { event: "*", schema: "public", table: "vehicle_documents", filter: `vehicle_id=eq.${id}` }, refresh);
    }
    channel.subscribe();
    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [driverId, vehicleIds, fetchDriverDetails]);

  return {
    driver: data || null,
    driverDocuments: data?.driver_documents || [],
    vehicles: data?.vehicles || [],
    vehicleDocuments: data?.vehicle_documents || [],
    isLoading,
    error,
    refetch: fetchDriverDetails,
    refetchDriver: fetchDriverDetails,
  };
}
