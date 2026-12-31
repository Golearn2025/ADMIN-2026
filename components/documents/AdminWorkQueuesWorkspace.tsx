"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EnforcementOffBanner } from "@/components/compliance/EnforcementOffBanner";
import { DriverOpsIdentity } from "@/components/documents/DriverOpsIdentity";
import { fleetIdentityMatchesSearch, remainingActionCount, workQueueHref } from "@/lib/compliance/work-queue";

type WorkQueueBucket =
  | "Admin Review Required"
  | "Driver Action Required"
  | "Official Verification Required"
  | "System Issues"
  | "No Action Required";

type FleetRow = {
  driverId: string;
  vehicleId?: string | null;
  driverCode: string | null;
  fullName?: string | null;
  phone?: string | null;
  email?: string | null;
  profilePhotoUrl?: string | null;
  vehicleMakeModel?: string | null;
  vehicleYear?: number | null;
  vehicleRegistration?: string | null;
  driverAuthority?: string | null;
  vehicleAuthority?: string | null;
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
  primaryProblemDocumentId?: string | null;
  primaryProblemDocumentType?: string | null;
  remainingAdminItems?: number;
  remainingDriverItems?: number;
  remainingPhotoItems?: number;
  remainingOfficialItems?: number;
  remainingActions?: number;
  autoApprovableEligibleDocs?: boolean;
  historicalApprovalConflict?: boolean;
  primaryReasonCode?: string | null;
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
  adminReviewExclusive?: number;
  driverActionExclusive?: number;
  officialVerificationExclusive?: number;
  remainingAdminItems?: number;
  remainingDriverItems?: number;
  remainingPhotoItems?: number;
  remainingOfficialItems?: number;
  accountApproved?: number;
  jobNotEligible?: number;
  autoApprovableEligibleDocs?: number;
  systemIssues?: number;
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bucket, setBucket] = useState<WorkQueueBucket>("Admin Review Required");
  const [search, setSearch] = useState("");
  const [authority, setAuthority] = useState("");
  const [documentType, setDocumentType] = useState("");
  const [jobEligibility, setJobEligibility] = useState("");
  const [blockerCount, setBlockerCount] = useState("");
  const [problemType, setProblemType] = useState("");
  const [actionOwner, setActionOwner] = useState("");
  const [historicalConflict, setHistoricalConflict] = useState("");
  const [severity, setSeverity] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 25;

  useEffect(() => {
    try {
      const stored = JSON.parse(sessionStorage.getItem("vl-driver-review-queue") || "{}") as {
        bucket?: WorkQueueBucket;
        search?: string;
        page?: number;
      };
      if (stored.bucket) setBucket(stored.bucket);
      if (stored.search) setSearch(stored.search);
      if (stored.page && stored.page > 0) setPage(stored.page);
    } catch {
      /* keep defaults */
    }
    void fetch("/api/admin/drivers/fleet-status", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("The administrator queue could not be loaded");
        setPayload(await response.json());
        setError(null);
      })
      .catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : "The administrator queue could not be loaded");
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!payload) return;
    sessionStorage.setItem(
      "vl-driver-review-queue",
      JSON.stringify({
        bucket,
        search,
        page,
        driverIds: (payload.drivers || payload.queue || [])
          .filter((row) => (row.workQueueBucket || "Admin Review Required") === bucket && fleetIdentityMatchesSearch(row, search))
          .map((row) => row.driverId),
      })
    );
  }, [payload, bucket, search, page]);

  const allRows = payload?.drivers || payload?.queue || [];
  const queue = useMemo(
    () =>
      allRows.filter((row) => {
        if (search.trim() && !fleetIdentityMatchesSearch(row, search)) return false;
        if (!search.trim() && (row.workQueueBucket || "Admin Review Required") !== bucket) return false;
        if (authority && ![row.driverAuthority, row.vehicleAuthority].some((value) => String(value || "").toLowerCase().includes(authority.toLowerCase()))) {
          return false;
        }
        if (documentType && !String(row.primaryProblemDocumentType || "").toLowerCase().includes(documentType.toLowerCase())) return false;
        if (jobEligibility && row.jobEligibility !== jobEligibility) return false;
        if (blockerCount === "1" && (row.remainingAdminItems || 0) !== 1) return false;
        if (blockerCount === "2-3" && !([2, 3].includes(row.remainingAdminItems || 0))) return false;
        if (blockerCount === "4+" && (row.remainingAdminItems || 0) < 4) return false;
        if (problemType && !(row.restrictionReasons || []).some((reason) => reason.toLowerCase().includes(problemType.toLowerCase()))) {
          return false;
        }
        if (actionOwner === "admin" && row.workQueueBucket !== "Admin Review Required") return false;
        if (actionOwner === "driver" && row.workQueueBucket !== "Driver Action Required") return false;
        if (actionOwner === "official" && row.workQueueBucket !== "Official Verification Required") return false;
        if (actionOwner === "system" && row.workQueueBucket !== "System Issues") return false;
        if (historicalConflict === "yes" && row.historicalApprovalConflict !== true) return false;
        if (severity && workQueueSeverity(row) !== severity) return false;
        return true;
      }),
    [allRows, bucket, search, authority, documentType, jobEligibility, blockerCount, problemType, actionOwner, historicalConflict, severity]
  );
  const pageCount = Math.max(1, Math.ceil(queue.length / pageSize));
  const rows = useMemo(() => queue.slice((page - 1) * pageSize, page * pageSize), [queue, page]);

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border bg-card p-4">
        <h2 className="text-base font-semibold">Administrator work queue</h2>
        <p className="text-sm text-muted-foreground">
          Each row opens the exact document, photograph or driver problem that needs a manual decision.
          Summary cards count unique drivers who still have that need, so one driver can appear in more than one card.
          Filter buttons assign each driver to one exclusive queue. Approved / Active drivers closest to Ready appear first.
        </p>
      </div>
      <EnforcementOffBanner />
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total drivers" value={payload?.summary.drivers} unit="unique drivers" />
        <Stat label="Approved / Active" value={payload?.summary.accountApproved} unit="unique drivers" />
        <Stat label="Currently compliant" value={payload?.summary.currentlyCompliant} unit="unique drivers" />
        <Stat label="Job Ready" value={payload?.summary.jobReady} unit="unique drivers" />
        <Stat label="Job Restricted" value={payload?.summary.jobRestricted} unit="unique drivers" />
        <Stat label="Not Eligible" value={payload?.summary.jobNotEligible} unit="unique drivers" />
        <Stat label="Activation ready" value={payload?.summary.activationReady} unit="unique drivers" />
        <Stat label="Live can receive jobs" value={payload?.summary.liveCanReceiveJobs} unit="unique drivers" />
        <Stat label="Administrator review" value={payload?.summary.needsAdminIntervention} unit="unique drivers" />
        <Stat label="Driver action required" value={payload?.summary.needsDriverUpload} unit="unique drivers" />
        <Stat label="Official verification" value={payload?.summary.needsOfficialVerification} unit="unique drivers" />
        <Stat label="Auto-revalidation candidates" value={payload?.summary.autoApprovableEligibleDocs} unit="unique drivers" />
        <Stat label="System issues" value={payload?.summary.systemIssues} unit="unique drivers" />
        <Stat label="Official verification · remaining checks" value={payload?.summary.remainingOfficialItems} unit="document checks" />
        <Stat label="Administrator review · remaining actions" value={payload?.summary.remainingAdminItems} unit="actions" />
        <Stat label="Driver upload · remaining actions" value={payload?.summary.remainingDriverItems} unit="actions" />
        <Stat label="Photographs · remaining actions" value={payload?.summary.remainingPhotoItems} unit="actions" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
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
            {item} · exclusive drivers ({payload ? allRows.filter((row) => (row.workQueueBucket || "Admin Review Required") === item).length : "—"})
          </Button>
        ))}
        <Input
          className="h-9 max-w-xs"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          placeholder="Search name, VL code, phone, email, registration"
          aria-label="Search work queue"
        />
        <Input className="h-9 max-w-[10rem]" value={authority} onChange={(event) => { setAuthority(event.target.value); setPage(1); }} placeholder="Authority" aria-label="Filter by authority" />
        <Input className="h-9 max-w-[12rem]" value={documentType} onChange={(event) => { setDocumentType(event.target.value); setPage(1); }} placeholder="Document type" aria-label="Filter by document type" />
        <Input className="h-9 max-w-[10rem]" value={jobEligibility} onChange={(event) => { setJobEligibility(event.target.value); setPage(1); }} placeholder="Job eligibility" aria-label="Filter by job eligibility" />
        <Input className="h-9 max-w-[8rem]" value={blockerCount} onChange={(event) => { setBlockerCount(event.target.value); setPage(1); }} placeholder="Blockers 1 / 2-3 / 4+" aria-label="Filter by blocker count" />
        <Input className="h-9 max-w-[12rem]" value={problemType} onChange={(event) => { setProblemType(event.target.value); setPage(1); }} placeholder="Problem type" aria-label="Filter by problem type" />
        <Input className="h-9 max-w-[10rem]" value={actionOwner} onChange={(event) => { setActionOwner(event.target.value); setPage(1); }} placeholder="Owner admin/driver/official/system" aria-label="Filter by action owner" />
        <Input className="h-9 max-w-[12rem]" value={historicalConflict} onChange={(event) => { setHistoricalConflict(event.target.value); setPage(1); }} placeholder="Historical conflict yes" aria-label="Filter by historical approval conflict" />
        <Input className="h-9 max-w-[12rem]" value={severity} onChange={(event) => { setSeverity(event.target.value); setPage(1); }} placeholder="Severity critical/high/medium/low" aria-label="Filter by severity" />
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {loading ? <p className="text-sm text-muted-foreground">Loading work queue…</p> : null}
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
              <th className="px-3 py-2">Remaining actions</th>
              <th className="px-3 py-2">Open</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.driverId} className="border-t border-border">
                <td className="px-3 py-2">
                  <DriverOpsIdentity
                    driverId={row.driverId}
                    fullName={row.fullName}
                    driverCode={row.driverCode}
                    profilePhotoUrl={row.profilePhotoUrl}
                    vehicleMakeModel={row.vehicleMakeModel}
                    vehicleYear={row.vehicleYear}
                    vehicleRegistration={row.vehicleRegistration}
                    driverAuthority={row.driverAuthority}
                    vehicleAuthority={row.vehicleAuthority}
                    phone={row.phone}
                    email={row.email}
                    showContact
                  />
                </td>
                <td className="px-3 py-2">{row.accountStatus || "—"}</td>
                <td className="px-3 py-2">{row.complianceStatus || (row.currentlyCompliant ? "Compliant" : "Non-Compliant")}</td>
                <td className="px-3 py-2">{row.jobEligibility || "—"}</td>
                <td className="px-3 py-2">{row.liveCanReceiveJobs ? "Yes, legacy rules" : "No"}</td>
                <td className="px-3 py-2">
                  <p>{row.restrictionReasons[0] || row.nextAction}</p>
                  <p className="text-xs text-muted-foreground">
                    {row.restrictionReasons.length} problem{row.restrictionReasons.length === 1 ? "" : "s"}
                    {row.jobEligibility && row.jobEligibility !== "Ready" ? " · blocks jobs" : " · does not block jobs"}
                  </p>
                  <p className="text-xs text-muted-foreground">Administrator action: {row.nextAction}</p>
                </td>
                <td className="px-3 py-2">{row.remainingActions ?? remainingActionCount(row)}</td>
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

function workQueueSeverity(row: FleetRow): "critical" | "high" | "medium" | "low" {
  if (row.liveCanReceiveJobs && row.jobEligibility && row.jobEligibility !== "Ready") return "critical";
  if (row.jobEligibility === "Restricted" || row.jobEligibility === "Not Eligible") return "high";
  if (row.workQueueBucket === "Official Verification Required" || row.workQueueBucket === "Admin Review Required") {
    return "medium";
  }
  return "low";
}

function Stat({ label, value, unit }: { label: string; value?: number; unit?: string }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold">{value ?? "—"}</div>
      {unit ? <div className="text-xs text-muted-foreground">{unit}</div> : null}
    </div>
  );
}
