"use client";

import { useEffect, useRef, useState } from "react";
import {
  documentExpiryBadgeCount,
  readDocumentExpiryAck,
  shouldRefreshDocumentExpiryAck,
  writeDocumentExpiryAck,
} from "./expiry-ack";
import { pushAdminAlert } from "./store";

type ExpiryPayload = {
  expiredCount: number;
  expiringCount: number;
};

const POLL_MS = 15 * 60 * 1000;

export function useDocumentExpiryAlerts() {
  const [expiredCount, setExpiredCount] = useState(0);
  const [expiringCount, setExpiringCount] = useState(0);
  const [badgeCount, setBadgeCount] = useState(0);
  const countsRef = useRef({ expired: 0, expiring: 0 });

  useEffect(() => {
    let cancelled = false;

    function applyCounts(expired: number, expiring: number) {
      const ack = readDocumentExpiryAck();
      if (shouldRefreshDocumentExpiryAck(expired, expiring, ack)) {
        writeDocumentExpiryAck({
          expired: Math.min(expired, ack?.expired ?? expired),
          expiring: Math.min(expiring, ack?.expiring ?? expiring),
        });
      }
      const nextAck = readDocumentExpiryAck();
      countsRef.current = { expired, expiring };
      setExpiredCount(expired);
      setExpiringCount(expiring);
      setBadgeCount(documentExpiryBadgeCount(expired, expiring, nextAck));

      if (documentExpiryBadgeCount(expired, expiring, nextAck) === 0) return;

      const day = new Date().toISOString().slice(0, 10);
      if (expired > 0) {
        pushAdminAlert({
          id: `document-expired:${day}:${expired}`,
          kind: "document",
          title: "Expired documents",
          body: `${expired} document${expired === 1 ? "" : "s"} ${
            expired === 1 ? "has" : "have"
          } expired`,
          href: "/reports/extraction?filter=expired",
        });
      }
      if (expiring > 0) {
        pushAdminAlert({
          id: `document-expiring:${day}:${expiring}`,
          kind: "document",
          title: "Documents expiring soon",
          body: `${expiring} document${expiring === 1 ? "" : "s"} expire within 30 days`,
          href: "/reports/extraction?filter=expiring",
        });
      }
    }

    async function load() {
      try {
        const response = await fetch("/api/admin/reports/document-expiry", {
          cache: "no-store",
        });
        if (!response.ok) return;
        const payload = (await response.json()) as ExpiryPayload;
        if (cancelled) return;
        applyCounts(Number(payload.expiredCount) || 0, Number(payload.expiringCount) || 0);
      } catch {
        // Alerts stay unchanged if the expiry check is unavailable.
      }
    }

    void load();
    const timer = window.setInterval(() => void load(), POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    const onAck = () => {
      applyCounts(countsRef.current.expired, countsRef.current.expiring);
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("admin-document-alerts-ack", onAck);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("admin-document-alerts-ack", onAck);
    };
  }, []);

  return { expiredCount, expiringCount, badgeCount };
}
