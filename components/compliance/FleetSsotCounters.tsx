"use client";

import { useComplianceRefresh } from "@/lib/compliance/refresh-bus";
import { useEffect, useState } from "react";

type Summary = {
  drivers?: number;
  accountApproved?: number;
  currentlyCompliant?: number;
  jobReady?: number;
  jobRestricted?: number;
  jobNotEligible?: number;
  activationReady?: number;
  liveCanReceiveJobs?: number;
  needsAdminIntervention?: number;
  needsDriverUpload?: number;
  needsOfficialVerification?: number;
  autoApprovableEligibleDocs?: number;
  systemIssues?: number;
};

const ITEMS: Array<{ key: keyof Summary; label: string; unit: string }> = [
  { key: "drivers", label: "Total drivers", unit: "unique drivers" },
  { key: "accountApproved", label: "Approved / Active", unit: "unique drivers" },
  { key: "currentlyCompliant", label: "Currently compliant", unit: "unique drivers" },
  { key: "jobReady", label: "Job Ready", unit: "unique drivers" },
  { key: "jobRestricted", label: "Job Restricted", unit: "unique drivers" },
  { key: "jobNotEligible", label: "Not Eligible", unit: "unique drivers" },
  { key: "activationReady", label: "Activation Ready", unit: "unique drivers" },
  { key: "liveCanReceiveJobs", label: "Legacy can_receive_jobs", unit: "unique drivers" },
  { key: "needsAdminIntervention", label: "Admin review required", unit: "unique drivers" },
  { key: "needsDriverUpload", label: "Driver action required", unit: "unique drivers" },
  { key: "needsOfficialVerification", label: "Official verification required", unit: "unique drivers" },
  { key: "systemIssues", label: "System issues", unit: "unique drivers" },
  { key: "autoApprovableEligibleDocs", label: "Auto-revalidation candidates", unit: "unique drivers" },
];

export function FleetSsotCounters() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [refreshTick, setRefreshTick] = useState(0);
  useComplianceRefresh(() => setRefreshTick((tick) => tick + 1));
  useEffect(() => {
    void fetch("/api/admin/drivers/fleet-status?summary=1", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Fleet counters could not be loaded");
        const payload = (await response.json()) as { summary?: Summary };
        setSummary(payload.summary || null);
      })
      .catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : "Fleet counters could not be loaded");
      });
  }, [refreshTick]);

  if (error) return <p className="px-4 text-sm text-destructive md:px-6">{error}</p>;

  return (
    <div className="grid gap-2 px-4 pb-3 sm:grid-cols-2 xl:grid-cols-4 md:px-6">
      {ITEMS.map((item) => (
        <div key={item.key} className="rounded-lg border border-border p-3">
          <div className="text-xs uppercase tracking-wide text-muted-foreground">{item.label}</div>
          <div className="text-lg font-semibold">{summary ? summary[item.key] ?? "—" : "—"}</div>
          <div className="text-xs text-muted-foreground">{item.unit}</div>
        </div>
      ))}
    </div>
  );
}
