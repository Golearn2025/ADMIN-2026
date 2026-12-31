"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EnforcementOffBanner } from "@/components/compliance/EnforcementOffBanner";
import { DriverOpsIdentity } from "@/components/documents/DriverOpsIdentity";
import { remainingActionCount, workQueueHref } from "@/lib/compliance/work-queue";
import { workQueueSeverity } from "@/lib/compliance/fleet-payload";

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
  page?: number;
  pageSize?: number;
  total?: number;
  pageCount?: number;
  exclusiveCounts?: {
    adminReview: number;
    driverAction: number;
    officialVerification: number;
    systemIssues: number;
    noAction: number;
  };
  filterOptions?: { authorities?: Array<string | null>; documentTypes?: Array<string | null> };
};

const BUCKETS: WorkQueueBucket[] = [
  "Admin Review Required",
  "Driver Action Required",
  "Official Verification Required",
  "System Issues",
  "No Action Required",
];

const QUEUE_STATE_KEY = "vl-driver-review-queue";

export function AdminWorkQueuesWorkspace() {
  const [payload, setPayload] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bucket, setBucket] = useState<WorkQueueBucket>("Admin Review Required");
  const [search, setSearch] = useState("");
  const [authority, setAuthority] = useState("");
  const [documentType, setDocumentType] = useState("");
  const [jobEligibility, setJobEligibility] = useState("");
  const [complianceStatus, setComplianceStatus] = useState("");
  const [blockerCount, setBlockerCount] = useState("");
  const [problemType, setProblemType] = useState("");
  const [actionOwner, setActionOwner] = useState("");
  const [historicalConflict, setHistoricalConflict] = useState("");
  const [severity, setSeverity] = useState("");
  const [quick, setQuick] = useState("");
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState(false);
  const [ready, setReady] = useState(false);
  const [restoreScroll, setRestoreScroll] = useState(false);
  const pageSize = 25;

  useEffect(() => {
    try {
      const stored = JSON.parse(sessionStorage.getItem(QUEUE_STATE_KEY) || "{}") as Record<string, string | number>;
      if (stored.bucket) setBucket(stored.bucket as WorkQueueBucket);
      if (stored.search) setSearch(String(stored.search));
      if (stored.page && Number(stored.page) > 0) setPage(Number(stored.page));
      if (stored.authority) setAuthority(String(stored.authority));
      if (stored.documentType) setDocumentType(String(stored.documentType));
      if (stored.jobEligibility) setJobEligibility(String(stored.jobEligibility));
      if (stored.complianceStatus) setComplianceStatus(String(stored.complianceStatus));
      if (stored.blockerCount) setBlockerCount(String(stored.blockerCount));
      if (stored.problemType) setProblemType(String(stored.problemType));
      if (stored.actionOwner) setActionOwner(String(stored.actionOwner));
      if (stored.historicalConflict) setHistoricalConflict(String(stored.historicalConflict));
      if (stored.severity) setSeverity(String(stored.severity));
      if (stored.quick) setQuick(String(stored.quick));
      if (typeof stored.scrollY === "number") setRestoreScroll(true);
    } catch {
      /* keep defaults */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
      bucket,
    });
    if (search) params.set("search", search);
    if (authority) params.set("authority", authority);
    if (documentType) params.set("documentType", documentType);
    if (jobEligibility) params.set("jobEligibility", jobEligibility);
    if (complianceStatus) params.set("complianceStatus", complianceStatus);
    if (blockerCount) params.set("blockerCount", blockerCount);
    if (problemType) params.set("problemType", problemType);
    if (actionOwner) params.set("actionOwner", actionOwner);
    if (historicalConflict) params.set("historicalConflict", historicalConflict);
    if (severity) params.set("severity", severity);
    if (quick) params.set("quick", quick);
    setLoading(true);
    void fetch(`/api/admin/drivers/fleet-status?${params.toString()}`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("The administrator queue could not be loaded");
        setPayload(await response.json());
        setError(null);
      })
      .catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : "The administrator queue could not be loaded");
      })
      .finally(() => setLoading(false));
  }, [ready, page, bucket, search, authority, documentType, jobEligibility, complianceStatus, blockerCount, problemType, actionOwner, historicalConflict, severity, quick]);

  useEffect(() => {
    if (!ready) return;
    sessionStorage.setItem(
      QUEUE_STATE_KEY,
      JSON.stringify({
        bucket,
        search,
        page,
        authority,
        documentType,
        jobEligibility,
        complianceStatus,
        blockerCount,
        problemType,
        actionOwner,
        historicalConflict,
        severity,
        quick,
        driverIds: (payload?.queue || []).map((row) => row.driverId),
        scrollY: window.scrollY,
      })
    );
  }, [ready, payload, bucket, search, page, authority, documentType, jobEligibility, complianceStatus, blockerCount, problemType, actionOwner, historicalConflict, severity, quick]);

  useEffect(() => {
    if (!restoreScroll || !payload) return;
    try {
      const stored = JSON.parse(sessionStorage.getItem(QUEUE_STATE_KEY) || "{}") as { scrollY?: number };
      if (typeof stored.scrollY === "number") window.scrollTo(0, stored.scrollY);
    } catch {
      /* ignore */
    }
    setRestoreScroll(false);
  }, [restoreScroll, payload]);

  const rows = payload?.queue || [];
  const pageCount = payload?.pageCount || 1;
  const exclusive = payload?.exclusiveCounts;
  const authorities = useMemo(
    () => (payload?.filterOptions?.authorities || []).filter((value): value is string => Boolean(value)),
    [payload]
  );

  function resetPage() {
    setPage(1);
  }

  return (
    <div className="space-y-3">
      <div className="rounded-lg border border-border bg-card px-4 py-3">
        <h2 className="text-base font-semibold">Administrator work queue</h2>
        <p className="text-sm text-muted-foreground">
          Open the exact document and field for the selected problem. Exclusive queues assign each driver to one bucket.
        </p>
      </div>
      <EnforcementOffBanner />
      <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-6">
        <Stat label="Total drivers" value={payload?.summary.drivers} />
        <Stat label="Approved / Active" value={payload?.summary.accountApproved} />
        <Stat label="Job Ready" value={payload?.summary.jobReady} />
        <Stat label="Restricted" value={payload?.summary.jobRestricted} />
        <Stat label="Admin Review" value={payload?.summary.needsAdminIntervention} hint="unique drivers" />
        <Stat label="Driver Action" value={payload?.summary.needsDriverUpload} hint="unique drivers" />
      </div>
      <button type="button" className="text-xs underline text-muted-foreground" onClick={() => setExpanded((value) => !value)}>
        {expanded ? "Hide extra fleet indicators" : "Show extra fleet indicators"}
      </button>
      {expanded ? (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Currently Compliant" value={payload?.summary.currentlyCompliant} />
          <Stat label="Activation Ready" value={payload?.summary.activationReady} />
          <Stat label="Official Verification" value={payload?.summary.needsOfficialVerification} hint="unique drivers" />
          <Stat label="System Issues" value={payload?.summary.systemIssues} />
          <Stat label="Auto-Revalidation Candidates" value={payload?.summary.autoApprovableEligibleDocs} />
          <Stat label="Remaining admin actions" value={payload?.summary.remainingAdminItems} />
          <Stat label="Remaining driver actions" value={payload?.summary.remainingDriverItems} />
          <Stat label="Remaining photo actions" value={payload?.summary.remainingPhotoItems} />
          <Stat label="Remaining official checks" value={payload?.summary.remainingOfficialItems} />
          <Stat label="Live legacy eligibility" value={payload?.summary.liveCanReceiveJobs} />
          <Stat label="Not Eligible" value={payload?.summary.jobNotEligible} />
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {BUCKETS.map((item) => (
          <Button
            key={item}
            type="button"
            size="sm"
            variant={bucket === item ? "default" : "outline"}
            onClick={() => {
              setBucket(item);
              resetPage();
            }}
          >
            {item} · exclusive (
            {item === "Admin Review Required"
              ? exclusive?.adminReview ?? "—"
              : item === "Driver Action Required"
                ? exclusive?.driverAction ?? "—"
                : item === "Official Verification Required"
                  ? exclusive?.officialVerification ?? "—"
                  : item === "System Issues"
                    ? exclusive?.systemIssues ?? "—"
                    : exclusive?.noAction ?? "—"}
            )
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {[
          ["live_risk", "Live risk"],
          ["one_fix", "One fix away"],
          ["documents_missing", "Documents missing"],
          ["mot", "MOT issues"],
          ["insurance", "Insurance issues"],
          ["authority", "Authority conflicts"],
          ["historical", "Historical approval conflicts"],
          ["photos", "Photos pending"],
          ["official", "Official verification"],
        ].map(([key, label]) => (
          <Button
            key={key}
            type="button"
            size="sm"
            variant={quick === key ? "default" : "outline"}
            onClick={() => {
              setQuick((current) => (current === key ? "" : key));
              resetPage();
            }}
          >
            {label}
          </Button>
        ))}
      </div>
      <div className="grid gap-2 md:grid-cols-3 xl:grid-cols-5">
        <Input
          className="h-9"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            resetPage();
          }}
          placeholder="Search name, VL code, registration, phone, email"
          aria-label="Search work queue"
        />
        <FilterSelect label="Job eligibility" value={jobEligibility} onChange={(value) => { setJobEligibility(value); resetPage(); }} options={["Ready", "Restricted", "Not Eligible"]} />
        <FilterSelect label="Compliance status" value={complianceStatus} onChange={(value) => { setComplianceStatus(value); resetPage(); }} options={["Compliant", "Needs Review", "Non-Compliant"]} />
        <FilterSelect label="Licensing authority" value={authority} onChange={(value) => { setAuthority(value); resetPage(); }} options={authorities} />
        <FilterSelect
          label="Document type"
          value={documentType}
          onChange={(value) => { setDocumentType(value); resetPage(); }}
          options={["pco_licence", "phv_licence", "mot_certificate", "insurance_certificate", "v5c_logbook", "driving_licence", "profile_photo"]}
        />
        <FilterSelect
          label="Problem type"
          value={problemType}
          onChange={(value) => { setProblemType(value); resetPage(); }}
          options={["authority", "MOT", "insurance", "missing", "expired", "photo", "classification", "registration"]}
        />
        <FilterSelect label="Severity" value={severity} onChange={(value) => { setSeverity(value); resetPage(); }} options={["critical", "high", "medium", "low"]} />
        <FilterSelect label="Action owner" value={actionOwner} onChange={(value) => { setActionOwner(value); resetPage(); }} options={[["admin", "Admin"], ["driver", "Driver"], ["official", "Official"], ["system", "System"]]} />
        <FilterSelect label="Historical conflict" value={historicalConflict} onChange={(value) => { setHistoricalConflict(value); resetPage(); }} options={[["yes", "Yes"], ["no", "No"]]} />
        <FilterSelect label="Number of blockers" value={blockerCount} onChange={(value) => { setBlockerCount(value); resetPage(); }} options={["1", "2-3", "4+"]} />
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
                    {` · ${workQueueSeverity(row)}`}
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
          Page {page} of {pageCount} · {payload?.total ?? 0} drivers
        </span>
        <Button type="button" variant="outline" disabled={page >= pageCount} onClick={() => setPage((current) => current + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<string | [string, string]>;
}) {
  return (
    <label className="text-xs text-muted-foreground">
      {label}
      <select
        className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground"
        value={value}
        aria-label={label}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">All</option>
        {options.map((option) => {
          const key = Array.isArray(option) ? option[0] : option;
          const text = Array.isArray(option) ? option[1] : option;
          return (
            <option key={key} value={key}>
              {text}
            </option>
          );
        })}
      </select>
    </label>
  );
}

function Stat({ label, value, hint }: { label: string; value?: number; hint?: string }) {
  return (
    <div className="rounded-lg border border-border px-3 py-2">
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold">{value ?? "—"}</div>
      {hint ? <div className="text-[11px] text-muted-foreground">{hint}</div> : null}
    </div>
  );
}
