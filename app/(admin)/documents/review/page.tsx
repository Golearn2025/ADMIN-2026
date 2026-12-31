"use client";

import { Suspense } from "react";
import { DriverReviewWorkspace } from "@/components/documents/DriverReviewWorkspace";

export default function DriverReviewPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading driver review…</div>}>
      <DriverReviewWorkspace />
    </Suspense>
  );
}
