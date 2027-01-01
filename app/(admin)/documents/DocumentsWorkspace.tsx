"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { DataTableShell } from "@/components/table";
import { documentTableColumns, type SharedDocumentRow } from "@/components/documents/SharedDocumentTable";
import { FleetDriverDossier } from "@/components/documents/FleetDriverDossier";
import { UnifiedDocumentReview } from "@/components/document-review/UnifiedDocumentReview";
import { ShadowExceptionWorkspace } from "@/components/documents/ShadowExceptionWorkspace";
import { AdminWorkQueuesWorkspace } from "@/components/documents/AdminWorkQueuesWorkspace";
import { FleetSsotCounters } from "@/components/compliance/FleetSsotCounters";
import { PhotoApprovalQueue } from "@/components/documents/PhotoApprovalQueue";
import { useComplianceRefresh } from "@/lib/compliance/refresh-bus";
import { fetchCompliancePayload } from "@/lib/document-intelligence/hooks/useDocumentCompliance";
import { DriverFleetStatusPanel } from "@/components/drivers/DriverFleetStatusPanel";
import type { DocumentComplianceRecord, DriverCompliancePayload } from "@/lib/document-intelligence/types";
import {
  DOCUMENT_LABELS,
  DRIVER_DOCUMENT_ORDER,
  VEHICLE_DOCUMENT_ORDER,
  VEHICLE_PHOTO_ORDER,
  fallbackComplianceRecord,
} from "@/lib/features/documents/document-display";
import { LICENCE_AUTHORITIES } from "@/lib/features/drivers/licence-authorities";

type DocumentRow = {
  id: string;
  driver_id?: string | null;
  vehicle_id?: string | null;
  document_type: string;
  status: string;
  expiry_date?: string | null;
  file_url?: string | null;
  licence_number?: string | null;
  issuing_authority?: string | null;
  driver_name?: string | null;
  driver_code?: string | null;
  driver_phone?: string | null;
  vehicle_plate?: string | null;
  entity_type?: string | null;
  identity_fields?: Record<string, string | null> | null;
  fields?: SharedDocumentRow["fields"];
  extracted_at?: string | null;
  admin_confirmed?: boolean;
  classification_mismatch?: boolean;
  classified_as?: string | null;
  official_status?: string | null;
  data_check?: string | null;
  blocks_jobs?: boolean;
  status_label?: string | null;
};

const FILTERS = [
  ["all", "All"],
  ["needs_review", "Needs Review"],
  ["verified", "Approved"],
  ["missing", "Missing"],
  ["expired", "Expired / Overdue"],
  ["expiring", "Expiring Soon"],
  ["ocr_issues", "OCR Issues"],
  ["rejected", "Rejected"],
] as const;

const STORAGE_KEY = "vl-documents-workspace";

type StoredState = {
  view: "driver" | "document" | "exceptions" | "queues" | "photos";
  filter: (typeof FILTERS)[number][0];
  search: string;
  page: number;
  pageSize: number;
  documentType: string;
  authority: string;
  expandedDriverId: string | null;
  scrollY: number;
};

function resolveDocumentEntityType(row: DocumentRow): "driver_document" | "vehicle_document" {
  if (row.entity_type === "vehicle_document" || row.entity_type === "vehicle") return "vehicle_document";
  if (row.entity_type === "driver_document" || row.entity_type === "driver") return "driver_document";
  if ((VEHICLE_DOCUMENT_ORDER as readonly string[]).includes(row.document_type)) return "vehicle_document";
  if (
    (VEHICLE_PHOTO_ORDER as readonly string[]).includes(row.document_type) ||
    row.document_type === "vehicle_photo_exterior_side" ||
    row.document_type === "vehicle_photo_interior"
  ) {
    return "vehicle_document";
  }
  if ((DRIVER_DOCUMENT_ORDER as readonly string[]).includes(row.document_type)) return "driver_document";
  return row.vehicle_id && !row.driver_id ? "vehicle_document" : "driver_document";
}

function filterFromParam(value: string | null): (typeof FILTERS)[number][0] {
  return FILTERS.some(([key]) => key === value) ? (value as (typeof FILTERS)[number][0]) : "needs_review";
}

function readStored(): StoredState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredState) : null;
  } catch {
    return null;
  }
}

export default function DocumentsWorkspace() {
  const searchParams = useSearchParams();
  const [hydrated, setHydrated] = useState(false);
  const [view, setView] = useState<"driver" | "document" | "exceptions" | "queues" | "photos">("queues");
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>(() =>
    filterFromParam(searchParams.get("filter"))
  );
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [documentType, setDocumentType] = useState("");
  const [authority, setAuthority] = useState("");
  const [expandedDriverId, setExpandedDriverId] = useState<string | null>(null);
  const [rows, setRows] = useState<DocumentRow[]>([]);
  const [driverRows, setDriverRows] = useState<DocumentRow[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [review, setReview] = useState<{
    driverId: string;
    driverName: string | null;
    driverCode?: string | null;
    vehicleRegistration?: string | null;
    phone?: string | null;
    record: DocumentComplianceRecord;
    queue: DocumentComplianceRecord[];
  } | null>(null);

  useEffect(() => {
    const stored = readStored();
    if (stored) {
      setView(stored.view || "queues");
      setFilter(stored.filter || filterFromParam(searchParams.get("filter")));
      setSearch(stored.search || "");
      setPage(stored.page || 1);
      setPageSize(stored.pageSize || 20);
      setDocumentType(stored.documentType || "");
      setAuthority(stored.authority || "");
      setExpandedDriverId(stored.expandedDriverId || null);
    }
    const param = searchParams.get("filter");
    if (param === "photos") {
      setView("photos");
      setPage(1);
    } else if (param === "exceptions") {
      setView("exceptions");
      setPage(1);
    } else if (param === "queue" || param === "queues") {
      setView("queues");
      setPage(1);
    } else if (param) {
      setFilter(filterFromParam(param));
      setPage(1);
    }
    const driverParam = searchParams.get("driver");
    if (driverParam) {
      setExpandedDriverId(driverParam);
      if (param !== "photos" && param !== "exceptions" && param !== "queue" && param !== "queues") {
        setView("driver");
      }
    }
    setHydrated(true);
    if (stored?.scrollY) {
      window.requestAnimationFrame(() => window.scrollTo(0, stored.scrollY));
    }
  }, [searchParams]);

  useEffect(() => {
    if (!hydrated) return;
    const state: StoredState = {
      view,
      filter,
      search,
      page,
      pageSize,
      documentType,
      authority,
      expandedDriverId,
      scrollY: window.scrollY,
    };
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [hydrated, view, filter, search, page, pageSize, documentType, authority, expandedDriverId]);

  const queryBase = useMemo(() => {
    const params = new URLSearchParams({
      q: search,
      filter,
    });
    if (documentType) params.set("documentType", documentType);
    if (authority) params.set("authority", authority);
    return params;
  }, [search, filter, documentType, authority]);

  const [refreshTick, setRefreshTick] = useState(0);
  useComplianceRefresh(() => setRefreshTick((tick) => tick + 1));

  useEffect(() => {
    if (view !== "document") return;
    const params = new URLSearchParams(queryBase);
    params.set("page", String(page));
    params.set("pageSize", String(pageSize));
    setIsLoading(true);
    void fetch(`/api/admin/documents?${params.toString()}`)
      .then((response) => response.json())
      .then((payload) => {
        setRows(payload.documents || payload.data || []);
        setTotal(payload.total || 0);
      })
      .catch(() => {
        setRows([]);
        setTotal(0);
      })
      .finally(() => setIsLoading(false));
  }, [view, page, pageSize, queryBase, refreshTick]);

  useEffect(() => {
    if (view !== "driver") return;
    let cancelled = false;
    if (!refreshTick) setIsLoading(true);
    async function loadAll() {
      const collected: DocumentRow[] = [];
      let current = 1;
      let expected = Infinity;
      while (collected.length < expected && current <= 20) {
        const params = new URLSearchParams(queryBase);
        params.set("page", String(current));
        params.set("pageSize", "100");
        const response = await fetch(`/api/admin/documents?${params.toString()}`);
        const payload = await response.json();
        const batch = payload.documents || [];
        expected = payload.total || 0;
        collected.push(...batch);
        if (batch.length < 100) break;
        current += 1;
      }
      if (!cancelled) setDriverRows(collected);
    }
    void loadAll()
      .catch(() => {
        if (!cancelled) setDriverRows([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [view, queryBase, refreshTick]);

  const groupedDrivers = useMemo(() => {
    const map = new Map<string, DocumentRow[]>();
    for (const row of driverRows) {
      const key = row.driver_id || "unknown";
      map.set(key, [...(map.get(key) || []), row]);
    }
    return [...map.entries()].map(([driverId, items]) => ({
      driverId,
      driverName: items[0]?.driver_name || "Driver",
      driverCode: items[0]?.driver_code || null,
      phone: items[0]?.driver_phone || null,
      items,
    }));
  }, [driverRows]);

  const pagedDrivers = groupedDrivers.slice((page - 1) * pageSize, page * pageSize);

  function toSharedRow(row: DocumentRow): SharedDocumentRow {
    return {
      id: row.id,
      documentType: row.document_type,
      status: row.status,
      expiryDate: row.expiry_date,
      fileUrl: row.file_url,
      entityType: resolveDocumentEntityType(row),
      licenceNumber: row.licence_number,
      issuingAuthority: row.issuing_authority,
      vehiclePlate: row.vehicle_plate,
      identityFields: row.identity_fields,
      fields: row.fields,
      extractedAt: row.extracted_at,
      adminConfirmed: row.admin_confirmed,
      classificationMismatch: row.classification_mismatch,
      classifiedAs: row.classified_as,
      officialStatus: row.official_status,
      dataCheck: row.data_check,
      blocksJobs: row.blocks_jobs,
      statusLabel: row.status_label,
      driverName: row.driver_name,
      driverCode: row.driver_code,
    };
  }

  async function openReview(row: DocumentRow) {
    if (!row.driver_id) return;
    const payload = await fetchCompliancePayload(row.driver_id);
    const record =
      payload.documents.find((item) => item.documentId === row.id) ||
      fallbackComplianceRecord({
        driverId: row.driver_id,
        documentId: row.status === "missing" || row.id.startsWith("missing-") ? null : row.id,
        documentType: row.document_type,
        entityType: resolveDocumentEntityType(row),
        vehicleId: resolveDocumentEntityType(row) === "vehicle_document" ? row.vehicle_id : null,
        status: row.status,
        fileUrl: row.file_url,
        expiryDate: row.expiry_date,
      });
    const queue = payload.documents.length
      ? payload.documents
      : [record];
    setReview({
      driverId: row.driver_id,
      driverName: row.driver_name || payload.driverName || null,
      driverCode: row.driver_code || null,
      vehicleRegistration: row.vehicle_plate || null,
      phone: row.driver_phone || payload.phone || null,
      record,
      queue,
    });
  }

  function closeReview() {
    const y = readStored()?.scrollY || window.scrollY;
    setReview(null);
    window.requestAnimationFrame(() => window.scrollTo(0, y));
  }

  return (
    <div className="min-w-0 max-w-full space-y-2 p-3 md:p-4">
      {view === "queues" ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-lg font-semibold">Documents / Work Queue</h1>
        </div>
      ) : (
        <PageHeader title="Documents" subtitle="Work Queue and document review" />
      )}
      {view !== "queues" ? <FleetSsotCounters /> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant={view === "driver" ? "default" : "outline"} onClick={() => { setView("driver"); setPage(1); }}>
          By Driver
        </Button>
        <Button type="button" variant={view === "document" ? "default" : "outline"} onClick={() => { setView("document"); setPage(1); }}>
          By Document
        </Button>
        <Button type="button" variant={view === "exceptions" ? "default" : "outline"} onClick={() => { setView("exceptions"); setPage(1); }}>
          Exceptions
        </Button>
        <Button type="button" variant={view === "queues" ? "default" : "outline"} onClick={() => { setView("queues"); setPage(1); }}>
          Work queue
        </Button>
        <Button type="button" variant={view === "photos" ? "default" : "outline"} onClick={() => { setView("photos"); setPage(1); }}>
          Photos
        </Button>
      </div>
      {view === "exceptions" ? <ShadowExceptionWorkspace /> : null}
      {view === "queues" ? <AdminWorkQueuesWorkspace /> : null}
      {view === "photos" ? (
        <PhotoApprovalQueue driverId={expandedDriverId} documentId={searchParams.get("document")} />
      ) : null}
      {view !== "exceptions" && view !== "queues" && view !== "photos" ? (
      <div className="flex flex-wrap gap-2">
        {FILTERS.map(([key, label]) => (
          <Button key={key} type="button" size="sm" variant={filter === key ? "default" : "outline"} onClick={() => { setFilter(key); setPage(1); }}>
            {label}
          </Button>
        ))}
      </div>
      ) : null}
      {view === "document" ? (
        <DataTableShell
          columns={documentTableColumns({
            showDriver: true,
            page,
            pageSize,
            onReview: (row) => {
              const source = rows.find((item) => item.id === row.id);
              if (source) void openReview(source);
            },
          })}
          rows={rows.map(toSharedRow)}
          totalRows={total}
          isLoading={isLoading}
          searchValue={search}
          onSearchChange={(value) => { setSearch(value); setPage(1); }}
          searchPlaceholder="Search driver, plate or document"
          filters={
            <>
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm sm:w-auto"
                value={documentType}
                onChange={(event) => { setDocumentType(event.target.value); setPage(1); }}
              >
                <option value="">Document Type</option>
                {Object.entries(DOCUMENT_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm sm:w-auto"
                value={authority}
                onChange={(event) => { setAuthority(event.target.value); setPage(1); }}
              >
                <option value="">Authority</option>
                {LICENCE_AUTHORITIES.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
                <option value="DVLA">DVLA</option>
              </select>
            </>
          }
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
          emptyTitle="No documents found"
          emptyDescription="No documents match the current filters."
          compact
          numberedPagination
          paginationItemNoun="documents"
          alwaysShowPagination
          getRowKey={(row) => row.id}
        />
      ) : view === "driver" ? (
        <DataTableShell
          columns={[
            {
              key: "row",
              header: "#",
              width: "48px",
              cell: (_row, index) => (
                <span className="text-[13px] tabular-nums text-muted-foreground">
                  {(page - 1) * pageSize + index + 1}
                </span>
              ),
            },
            {
              key: "driver",
              header: "Driver",
              cell: (driver) => (
                <div className="min-w-0">
                  <div className="font-medium break-words">{driver.driverName}</div>
                  <div className="text-xs text-[#D6B25E] sm:hidden">{driver.driverCode || "—"}</div>
                </div>
              ),
            },
            {
              key: "code",
              header: "Driver ID",
              className: "hidden sm:table-cell",
              cell: (driver) => <span className="whitespace-nowrap text-[#D6B25E]">{driver.driverCode || "—"}</span>,
            },
            {
              key: "docs",
              header: "Documents",
              className: "hidden sm:table-cell",
              cell: (driver) => (
                <span className="text-muted-foreground">{driver.items.length} in this filter</span>
              ),
            },
            {
              key: "actions",
              header: "Actions",
              className: "sticky right-0 z-[2] w-[76px] bg-card text-right sm:w-auto",
              cell: (driver) => (
                <div className="text-right">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setExpandedDriverId((current) => (current === driver.driverId ? null : driver.driverId))
                    }
                  >
                    {expandedDriverId === driver.driverId ? "Hide" : "Open"}
                  </Button>
                </div>
              ),
            },
          ]}
          rows={pagedDrivers}
          totalRows={groupedDrivers.length}
          isLoading={isLoading}
          searchValue={search}
          onSearchChange={(value) => { setSearch(value); setPage(1); }}
          searchPlaceholder="Search driver, plate or document"
          filters={
            <>
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm sm:w-auto"
                value={documentType}
                onChange={(event) => { setDocumentType(event.target.value); setPage(1); }}
              >
                <option value="">Document Type</option>
                {Object.entries(DOCUMENT_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm sm:w-auto"
                value={authority}
                onChange={(event) => { setAuthority(event.target.value); setPage(1); }}
              >
                <option value="">Authority</option>
                {LICENCE_AUTHORITIES.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
                <option value="DVLA">DVLA</option>
              </select>
            </>
          }
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
          emptyTitle="No drivers found"
          emptyDescription="No drivers match the current filters."
          compact
          numberedPagination
          paginationItemNoun="drivers"
          alwaysShowPagination
          getRowKey={(driver) => driver.driverId}
        />
      ) : null}

      {view === "driver" && expandedDriverId ? (
        <div className="space-y-3">
          <DriverFleetStatusPanel driverId={expandedDriverId} />
          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <FleetDriverDossier driverId={expandedDriverId} focusDocumentId={searchParams.get("document")} />
          </div>
        </div>
      ) : null}

      {review && (
        <UnifiedDocumentReview
          driverId={review.driverId}
          driverName={review.driverName}
          driverCode={review.driverCode}
          vehicleRegistration={review.vehicleRegistration}
          phone={review.phone}
          record={review.record}
          queue={review.queue}
          onClose={closeReview}
          onNavigate={(next) => setReview({ ...review, record: next })}
          onApprovedNext={(next) => {
            if (!next) {
              closeReview();
              return;
            }
            setReview({ ...review, record: next });
          }}
        />
      )}
    </div>
  );
}
