"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UnifiedDocumentReview } from "@/components/document-review/UnifiedDocumentReview";
import type { DocumentComplianceRecord, DriverCompliancePayload } from "@/lib/document-intelligence/types";
import { DRIVER_DOC_LABELS, VEHICLE_DOC_LABELS } from "@/lib/features/drivers/compliance.utils";
import { formatUkDate } from "@/lib/utils/uk-date";

type DocumentRow = {
  id: string;
  driver_id?: string | null;
  vehicle_id?: string | null;
  document_type: string;
  status: string;
  expiry_date?: string | null;
  driver_name?: string | null;
  driver_phone?: string | null;
  entity_type?: string | null;
};

const FILTERS = [
  ["all", "All"],
  ["needs_review", "Needs Review"],
  ["verified", "Verified"],
  ["missing", "Missing"],
  ["expired", "Expired"],
  ["expiring", "Expiring Soon"],
  ["rejected", "Rejected"],
] as const;

function labelFor(type: string) {
  return DRIVER_DOC_LABELS[type] || VEHICLE_DOC_LABELS[type] || type.replace(/_/g, " ");
}

function filterFromParam(value: string | null): (typeof FILTERS)[number][0] {
  return FILTERS.some(([key]) => key === value) ? (value as (typeof FILTERS)[number][0]) : "needs_review";
}

export default function DocumentsWorkspace() {
  const searchParams = useSearchParams();
  const [view, setView] = useState<"driver" | "document">("document");
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>(() => filterFromParam(searchParams.get("filter")));
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<DocumentRow[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [review, setReview] = useState<{
    driverId: string;
    driverName: string | null;
    phone?: string | null;
    record: DocumentComplianceRecord;
    queue: DocumentComplianceRecord[];
  } | null>(null);

  useEffect(() => {
    setFilter(filterFromParam(searchParams.get("filter")));
    setPage(1);
  }, [searchParams]);

  useEffect(() => {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: "20",
      q: search,
    });
    params.set("filter", filter);
    void fetch(`/api/admin/documents?${params.toString()}`)
      .then((response) => response.json())
      .then((payload) => {
        setRows(payload.documents || payload.data || []);
        setTotal(payload.total || 0);
        setCounts(payload.counts || {});
      })
      .catch(() => {
        setRows([]);
        setTotal(0);
      });
  }, [filter, page, search]);

  const grouped = useMemo(() => {
    const map = new Map<string, DocumentRow[]>();
    for (const row of rows) {
      const key = row.driver_id || row.driver_name || "unknown";
      map.set(key, [...(map.get(key) || []), row]);
    }
    return [...map.entries()];
  }, [rows]);

  async function openReview(row: DocumentRow) {
    if (!row.driver_id) return;
    if (row.status === "missing" || row.id.startsWith("missing-")) {
      window.location.href = `/drivers?driver=${row.driver_id}`;
      return;
    }
    const response = await fetch(`/api/admin/drivers/${row.driver_id}/document-compliance`);
    const payload = (await response.json()) as DriverCompliancePayload;
    const record = payload.documents.find((item) => item.documentId === row.id) || payload.documents[0];
    if (!record) return;
    setReview({
      driverId: row.driver_id,
      driverName: row.driver_name || null,
      phone: row.driver_phone || null,
      record,
      queue: payload.documents,
    });
  }

  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader title="Documents" subtitle="One workspace for driver and vehicle documents" />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant={view === "driver" ? "default" : "outline"} onClick={() => setView("driver")}>
          By Driver
        </Button>
        <Button type="button" variant={view === "document" ? "default" : "outline"} onClick={() => setView("document")}>
          By Document
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        {FILTERS.map(([key, label]) => (
          <Button key={key} type="button" size="sm" variant={filter === key ? "default" : "outline"} onClick={() => { setFilter(key); setPage(1); }}>
            {label}
            {counts[key] != null ? ` (${counts[key]})` : ""}
          </Button>
        ))}
      </div>
      <Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search driver, plate or document" />
      {view === "document" ? (
        <>
          <div className="space-y-3 md:hidden">
            {rows.map((row) => (
              <div key={row.id} className="rounded-lg border border-border p-3">
                <p className="break-words font-medium">{labelFor(row.document_type)}</p>
                <p className="break-words text-sm text-muted-foreground">{row.driver_name || "—"}</p>
                <p className="mt-1 text-sm">{row.status}{row.expiry_date ? ` · ${formatUkDate(row.expiry_date)}` : ""}</p>
                <Button type="button" size="sm" className="mt-3 w-full" onClick={() => void openReview(row)}>
                  {row.status === "missing" ? "Open driver" : "Review"}
                </Button>
              </div>
            ))}
          </div>
          <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                  <th className="p-3">Document</th>
                  <th className="p-3">Driver</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Expiry</th>
                  <th className="p-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-border">
                    <td className="p-3">{labelFor(row.document_type)}</td>
                    <td className="p-3">{row.driver_name || "—"}</td>
                    <td className="p-3">{row.status}</td>
                    <td className="p-3">{row.expiry_date ? formatUkDate(row.expiry_date) : "—"}</td>
                    <td className="p-3">
                      <Button type="button" size="sm" onClick={() => void openReview(row)}>
                        {row.status === "missing" ? "Open driver" : "Review"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="space-y-4">
          {grouped.map(([key, items]) => (
            <div key={key} className="rounded-lg border border-border p-3">
              <h3 className="mb-2 break-words font-semibold">{items[0]?.driver_name || "Driver"}</h3>
              <div className="space-y-2">
                {items.map((row) => (
                  <div key={row.id} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <span className="min-w-0 break-words text-sm">{labelFor(row.document_type)} · {row.status}</span>
                    <Button type="button" size="sm" variant="outline" className="w-full sm:w-auto" onClick={() => void openReview(row)}>
                      {row.status === "missing" ? "Open driver" : "Review"}
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between">
        <span>{total} documents</span>
        <div className="flex gap-2">
          <Button type="button" variant="outline" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
            Previous
          </Button>
          <Button type="button" variant="outline" disabled={page * 20 >= total} onClick={() => setPage((value) => value + 1)}>
            Next
          </Button>
        </div>
      </div>
      {review && (
        <UnifiedDocumentReview
          driverId={review.driverId}
          driverName={review.driverName}
          phone={review.phone}
          record={review.record}
          queue={review.queue}
          onClose={() => setReview(null)}
          onApprovedNext={(next) => {
            if (!next) {
              setReview(null);
              return;
            }
            setReview({ ...review, record: next });
          }}
        />
      )}
    </div>
  );
}
