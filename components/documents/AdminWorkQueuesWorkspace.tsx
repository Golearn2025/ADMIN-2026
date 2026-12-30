"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";

type FleetRow = {
  driverId: string;
  driverCode: string | null;
  currentlyCompliant: boolean;
  activationReady: boolean;
  liveCanReceiveJobs: boolean;
  photosOnly: boolean;
  needsOfficialVerification: boolean;
  needsAdminIntervention: boolean;
  needsDriverUpload: boolean;
  needsPhotoUpload: boolean;
  nextAction: string;
  activationDistance: number;
  restrictionReasons: string[];
};

type Summary = {
  drivers: number;
  currentlyCompliant: number;
  activationReady: number;
  liveCanReceiveJobs: number;
  photosOnly: number;
  needsOfficialVerification: number;
  needsAdminIntervention: number;
  needsDriverUpload: number;
};

type Payload = {
  summary: Summary;
  queue: FleetRow[];
};

export function AdminWorkQueuesWorkspace() {
  const [payload, setPayload] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 25;

  useEffect(() => {
    void fetch("/api/admin/drivers/fleet-status")
      .then(async (response) => {
        if (!response.ok) throw new Error("The administrator queue could not be loaded");
        setPayload(await response.json());
        setError(null);
      })
      .catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : "The administrator queue could not be loaded");
      });
  }, []);

  const queue = payload?.queue || [];
  const pageCount = Math.max(1, Math.ceil(queue.length / pageSize));
  const rows = useMemo(() => queue.slice((page - 1) * pageSize, page * pageSize), [queue, page]);

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border bg-card p-4">
        <h2 className="text-base font-semibold">Administrator work queue</h2>
        <p className="text-sm text-muted-foreground">
          One queue for the whole fleet, ordered by how close each driver is to activation. Official verification stays separate from document approval. Enforcement is not active.
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Currently compliant" value={payload?.summary.currentlyCompliant} />
        <Stat label="Activation ready" value={payload?.summary.activationReady} />
        <Stat label="Live can receive jobs" value={payload?.summary.liveCanReceiveJobs} />
        <Stat label="Official verification" value={payload?.summary.needsOfficialVerification} />
        <Stat label="Administrator review" value={payload?.summary.needsAdminIntervention} />
        <Stat label="Driver upload" value={payload?.summary.needsDriverUpload} />
        <Stat label="Photos only" value={payload?.summary.photosOnly} />
        <Stat label="Fleet" value={payload?.summary.drivers} />
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="min-w-full text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th className="px-3 py-2">Driver</th>
              <th className="px-3 py-2">Next action</th>
              <th className="px-3 py-2">Currently compliant</th>
              <th className="px-3 py-2">Live jobs</th>
              <th className="px-3 py-2">Reason</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.driverId} className="border-t border-border">
                <td className="px-3 py-2">{row.driverCode || "—"}</td>
                <td className="px-3 py-2">{row.nextAction}</td>
                <td className="px-3 py-2">{row.currentlyCompliant ? "Yes" : "No"}</td>
                <td className="px-3 py-2">{row.liveCanReceiveJobs ? "Yes" : "No"}</td>
                <td className="px-3 py-2 text-muted-foreground">{row.restrictionReasons[0] || row.nextAction}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>
          Previous
        </Button>
        <span className="text-sm text-muted-foreground">
          Page {page} of {pageCount}
        </span>
        <Button type="button" variant="outline" disabled={page >= pageCount} onClick={() => setPage((current) => current + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value?: number }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold">{value ?? "—"}</div>
    </div>
  );
}
