"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EnforcementOffBanner } from "@/components/compliance/EnforcementOffBanner";
import { workQueueHref } from "@/lib/compliance/work-queue";

type WorkQueueBucket =
  | "Admin Review Required"
  | "Driver Action Required"
  | "Official Verification Required"
  | "System Issues"
  | "No Action Required";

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
  jobEligibility?: string;
  complianceStatus?: string;
  accountStatus?: string;
  workQueueBucket?: WorkQueueBucket;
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
  jobReady?: number;
  jobRestricted?: number;
};

type Payload = {
  summary: Summary;
  queue: FleetRow[];
  drivers?: FleetRow[];
  groups?: Record<string, FleetRow[]>;
};

const BUCKETS: WorkQueueBucket[] = [
  "Admin Review Required",
  "Driver Action Required",
  "Official Verification Required",
  "System Issues",
  "No Action Required",
];

export function AdminWorkQueuesWorkspace() {
  const [payload, setPayload] = useState<Payload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [bucket, setBucket] = useState<WorkQueueBucket>("Admin Review Required");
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

  const allRows = payload?.drivers || payload?.queue || [];
  const queue = useMemo(
    () => allRows.filter((row) => (row.workQueueBucket || "Admin Review Required") === bucket),
    [allRows, bucket]
  );
  const pageCount = Math.max(1, Math.ceil(queue.length / pageSize));
  const rows = useMemo(() => queue.slice((page - 1) * pageSize, page * pageSize), [queue, page]);

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border bg-card p-4">
        <h2 className="text-base font-semibold">Administrator work queue</h2>
        <p className="text-sm text-muted-foreground">
          Each row opens the document, photograph or driver problem that needs a manual decision.
        </p>
      </div>
      <EnforcementOffBanner />
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Currently compliant" value={payload?.summary.currentlyCompliant} />
        <Stat label="Job Ready" value={payload?.summary.jobReady} />
        <Stat label="Job Restricted" value={payload?.summary.jobRestricted} />
        <Stat label="Activation ready" value={payload?.summary.activationReady} />
        <Stat label="Live can receive jobs" value={payload?.summary.liveCanReceiveJobs} />
        <Stat label="Official verification" value={payload?.summary.needsOfficialVerification} />
        <Stat label="Administrator review" value={payload?.summary.needsAdminIntervention} />
        <Stat label="Driver upload" value={payload?.summary.needsDriverUpload} />
        <Stat label="Photos only" value={payload?.summary.photosOnly} />
        <Stat label="Fleet" value={payload?.summary.drivers} />
      </div>
      <div className="flex flex-wrap gap-2">
        {BUCKETS.map((item) => (
          <Button
            key={item}
            type="button"
            size="sm"
            variant={bucket === item ? "default" : "outline"}
            onClick={() => {
              setBucket(item);
              setPage(1);
            }}
          >
            {item} ({allRows.filter((row) => (row.workQueueBucket || "Admin Review Required") === item).length || (payload ? 0 : "—")})
          </Button>
        ))}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="min-w-full text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th className="px-3 py-2">Driver</th>
              <th className="px-3 py-2">Account Status</th>
              <th className="px-3 py-2">Compliance Status</th>
              <th className="px-3 py-2">Job Eligibility</th>
              <th className="px-3 py-2">Live jobs</th>
              <th className="px-3 py-2">Problem</th>
              <th className="px-3 py-2">Open</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.driverId} className="border-t border-border">
                <td className="px-3 py-2">{row.driverCode || "—"}</td>
                <td className="px-3 py-2">{row.accountStatus || "—"}</td>
                <td className="px-3 py-2">{row.complianceStatus || (row.currentlyCompliant ? "Compliant" : "Non-Compliant")}</td>
                <td className="px-3 py-2">{row.jobEligibility || "—"}</td>
                <td className="px-3 py-2">{row.liveCanReceiveJobs ? "Yes, legacy rules" : "No"}</td>
                <td className="px-3 py-2">{row.restrictionReasons[0] || row.nextAction}</td>
                <td className="px-3 py-2">
                  <Link className="text-sm underline" href={workQueueHref(row)}>
                    Open problem
                  </Link>
                </td>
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
