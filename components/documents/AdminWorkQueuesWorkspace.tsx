"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { DataTableShell, type DataTableColumn } from "@/components/table";
import { EnforcementOffBanner } from "@/components/compliance/EnforcementOffBanner";
import { DriverOpsIdentity } from "@/components/documents/DriverOpsIdentity";
import { DocumentStatusBadge } from "@/components/documents/DocumentStatusBadge";
import { useComplianceRefresh } from "@/lib/compliance/refresh-bus";
import type { WorkQueueGroup } from "@/lib/compliance/review-engine";
import type { WorkQueueListRow } from "@/lib/compliance/fleet-payload";
import { compareGroupedQueueRows, fleetIdentityMatchesSearch, INFORMATIONAL_QUEUE_GROUPS, inWorkQueue, leadQueueIssue, OPERATIONAL_QUEUE_GROUPS, reviewIssueHref } from "@/lib/compliance/work-queue";

type Payload = {
  summary: { drivers: number; accountApproved?: number; jobReady?: number; jobRestricted?: number };
  queue: WorkQueueListRow[];
  filterOptions?: { authorities?: Array<string | null> };
};

const QUEUE_STATE_KEY = "vl-driver-review-queue";
const GROUPS: string[] = [...OPERATIONAL_QUEUE_GROUPS, ...INFORMATIONAL_QUEUE_GROUPS];

export function AdminWorkQueuesWorkspace() {
  const [payload, setPayload] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [group, setGroup] = useState("");
  const [search, setSearch] = useState("");
  const [authority, setAuthority] = useState("");
  const [includeInactive, setIncludeInactive] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const stored = JSON.parse(sessionStorage.getItem(QUEUE_STATE_KEY) || "{}");
      if (GROUPS.includes(stored.group)) setGroup(stored.group);
      if (stored.search) setSearch(String(stored.search));
      if (stored.authority) setAuthority(String(stored.authority));
      if (Number(stored.page) > 0) setPage(Number(stored.page));
      setIncludeInactive(stored.includeInactive === true);
    } catch {
      /* keep defaults */
    }
    setReady(true);
  }, []);

  const load = useCallback(() => {
    void fetch(`/api/admin/drivers/fleet-status?all=1`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("The work queue could not be loaded");
        setPayload((await response.json()) as Payload);
        setError(null);
      })
      .catch((loadError: unknown) => setError(loadError instanceof Error ? loadError.message : "The work queue could not be loaded"))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);
  useComplianceRefresh(load);

  const scoped = useMemo(
    () =>
      (payload?.queue || [])
        .filter((row) => (includeInactive || inWorkQueue(row)) && (row.workQueueGroups || []).length > 0)
        .filter((row) => fleetIdentityMatchesSearch(row, search) && (!authority || row.driverAuthority === authority || row.vehicleAuthority === authority))
        .sort(compareGroupedQueueRows),
    [payload, includeInactive, search, authority]
  );
  const filtered = useMemo(
    () => (group ? scoped.filter((row) => row.workQueueGroups?.includes(group as WorkQueueGroup)) : scoped),
    [scoped, group]
  );
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));

  useEffect(() => {
    if (!ready || !payload) return;
    sessionStorage.setItem(QUEUE_STATE_KEY, JSON.stringify({ group, search, authority, includeInactive, page: currentPage, driverIds: filtered.map((row) => row.driverId) }));
  }, [ready, payload, filtered, group, search, authority, includeInactive, currentPage]);

  const groupButtons = (title: string, groups: WorkQueueGroup[]) => (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-muted-foreground">{title}</p>
      <div className="flex flex-wrap gap-2">
        {groups.map((item) => (
          <Button key={item} type="button" size="sm" variant={group === item ? "default" : "outline"} aria-pressed={group === item} onClick={() => { setGroup(group === item ? "" : item); setPage(1); }}>
            {item} ({scoped.filter((row) => row.workQueueGroups?.includes(item)).length})
          </Button>
        ))}
      </div>
    </div>
  );

  const columns: DataTableColumn<WorkQueueListRow>[] = [
    {
      key: "driver",
      header: "Driver",
      cell: (row) => (
        <div className="min-w-[140px]">
          <DriverOpsIdentity driverId={row.driverId} fullName={row.fullName} driverCode={row.driverCode} profilePhotoUrl={row.profilePhotoUrl} vehicleMakeModel={row.vehicleMakeModel} vehicleYear={row.vehicleYear} vehicleRegistration={row.vehicleRegistration} driverAuthority={row.driverAuthority} vehicleAuthority={row.vehicleAuthority} />
          <div className="mt-2 space-y-1 md:hidden">
            <DocumentStatusBadge label={row.jobEligibility} />
            <Issue row={row} group={group} />
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      className: "hidden md:table-cell",
      cell: (row) => (
        <div className="space-y-1 text-xs text-muted-foreground">
          <DocumentStatusBadge label={row.jobEligibility} />
          <p>Legal: {row.complianceStatus}</p>
          <p>Commercial: {row.commercialStandardsReady ? "Met" : "Not met"}</p>
          {row.accountStatus !== "Approved / Active" ? <p>Account: {row.accountStatus}</p> : null}
        </div>
      ),
    },
    { key: "issue", header: "Issue", className: "hidden md:table-cell", cell: (row) => <Issue row={row} group={group} /> },
    {
      key: "open",
      header: "",
      className: "text-right",
      cell: (row) => (
        <Button asChild size="sm"><Link href={reviewIssueHref(row.driverId, leadQueueIssue(row, group))}>Review</Link></Button>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <EnforcementOffBanner />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {([["Total drivers", payload?.summary.drivers], ["Active", payload?.summary.accountApproved], ["Job Ready", payload?.summary.jobReady], ["Restricted", payload?.summary.jobRestricted]] as const).map(([label, value]) => (
          <div key={label} className="rounded-md border border-border px-3 py-2">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="text-lg font-semibold">{value ?? "—"}</div>
          </div>
        ))}
      </div>
      {groupButtons("Blocking jobs", OPERATIONAL_QUEUE_GROUPS)}
      {groupButtons("Data quality and follow-up", INFORMATIONAL_QUEUE_GROUPS)}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <DataTableShell
        columns={columns}
        rows={filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)}
        totalRows={filtered.length}
        isLoading={loading}
        searchValue={search}
        onSearchChange={(value) => { setSearch(value); setPage(1); }}
        searchPlaceholder="Search driver or vehicle"
        filters={
          <>
            <select aria-label="Licensing authority" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={authority} onChange={(event) => { setAuthority(event.target.value); setPage(1); }}>
              <option value="">All authorities</option>
              {(payload?.filterOptions?.authorities || []).filter(Boolean).map((item) => <option key={item} value={item!}>{item}</option>)}
            </select>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input type="checkbox" checked={includeInactive} onChange={(event) => { setIncludeInactive(event.target.checked); setPage(1); }} />
              Include incomplete and inactive accounts
            </label>
          </>
        }
        page={currentPage}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
        paginationItemNoun="drivers"
        getRowKey={(row) => row.driverId}
        emptyTitle="No drivers in this group"
        emptyDescription="Choose another group or clear the filters."
        compact
      />
    </div>
  );
}

function Issue({ row, group }: { row: WorkQueueListRow; group: string }) {
  const issue = leadQueueIssue(row, group);
  const blockers = row.blockers?.length || 0;
  const quality = row.qualityIssues?.length || 0;
  return (
    <div className="max-w-md space-y-0.5 text-sm">
      {issue ? (
        <>
          <p className="font-medium">{issue.documentLabel}{issue.fieldLabel ? ` · ${issue.fieldLabel}` : ""}</p>
          <p>{issue.reason}</p>
          <p className="text-xs text-muted-foreground">{issue.owner}: {issue.action}</p>
        </>
      ) : <p>{row.nextAction}</p>}
      <p className="text-xs">
        <span className={blockers ? "text-amber-500" : "text-muted-foreground"}>{blockers ? `${blockers} blocking ${blockers === 1 ? "issue" : "issues"}` : "Does not block jobs"}</span>
        {quality ? <span className="text-muted-foreground"> · {quality} follow-up</span> : null}
      </p>
    </div>
  );
}
