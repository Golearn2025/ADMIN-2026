"use client";

import { useEffect, useRef } from "react";
import type { DriverCompliancePayload } from "@/lib/document-intelligence/types";

const EVENT = "vl:compliance-changed";
export type ComplianceChange = { driverId: string | null; payload?: DriverCompliancePayload | null };

/** Tell every mounted view that compliance data changed. */
export function notifyComplianceChanged(driverId: string | null, payload?: DriverCompliancePayload | null) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<ComplianceChange>(EVENT, { detail: { driverId, payload } }));
}

export function useComplianceRefresh(handler: (change: ComplianceChange) => void, driverId?: string | null) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const listener = (event: Event) => {
      const change = (event as CustomEvent<ComplianceChange>).detail;
      if (driverId && change.driverId && change.driverId !== driverId) return;
      ref.current(change);
    };
    window.addEventListener(EVENT, listener);
    return () => window.removeEventListener(EVENT, listener);
  }, [driverId]);
}
