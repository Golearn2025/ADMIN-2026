"use client";

import { useEffect } from "react";

export function DocumentAutoReviewPoller() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_DISABLE_AUTO_REVIEW === "1") return;
    let cancelled = false;

    const tick = async () => {
      if (cancelled) return;
      try {
        await fetch("/api/admin/documents/auto-review", { method: "POST" });
      } catch {
        // The next interval retries the queue.
      }
    };

    void tick();
    const timer = window.setInterval(() => {
      void tick();
    }, 20000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  return null;
}
