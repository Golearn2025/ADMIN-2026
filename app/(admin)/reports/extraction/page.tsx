"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FileText } from "lucide-react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/common";
import { DataTableShell } from "@/components/table";
import { ExtractionReviewPanel } from "@/components/document-intelligence/ExtractionReviewPanel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { DriverCompliancePayload } from "@/lib/document-intelligence/types";
import {
  TYPE_LABELS,
  getExpiryColumns,
  getExtractionColumns,
  getReviewQueueColumns,
  type ExpiryItem,
  type ExtractionRow,
  type ReviewQueueRow,
} from "./extraction.columns";

type ReportPayload = {
  generatedAt: string;
  autoConfirmConfidence: number;
  page: number;
  pageSize: number;
  total: number;
  rows: ExtractionRow[];
  totals: {
    documents: number;
    extracted: number;
    confirmed: number;
    needsReview: number;
    mismatches: number;
    expired: number;
    expiring: number;
  };
  scanJob?: {
    running: boolean;
    startedAt: string | null;
    finishedAt: string | null;
    driversTotal: number;
    driversDone: number;
    scanned: number;
    failed: number;
    error: string | null;
  };
  queue: {
    page: number;
    pageSize: number;
    total: number;
    driverIds: string[];
    rows: ReviewQueueRow[];
    totals: {
      drivers: number;
      ready: number;
      needsChecking: number;
      incomplete: number;
      expired: number;
      tfl: number;
      hertsmere: number;
      castlePoint: number;
      needsAuthority: number;
      needsReview: number;
    };
  };
};

type ExpiryPayload = {
  expiredCount: number;
  expiringCount: number;
  items: ExpiryItem[];
};

type FilterKey = "all" | "review" | "confirmed" | "mismatch" | "expired" | "expiring";
type QueueKey = "check" | "ready" | "incomplete" | "expired" | "all";
type AuthorityKey = "all" | "TfL" | "Hertsmere" | "Castle Point" | "Other" | "missing" | "unclear";

export default function DocumentExtractionReportPage() {
  const router = useRouter();
  const [data, setData] = useState<ReportPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState<FilterKey>("review");
  const [queue, setQueue] = useState<QueueKey>("check");
  const [authority, setAuthority] = useState<AuthorityKey>("all");
  const [searchValue, setSearchValue] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [documentType, setDocumentType] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [queuePage, setQueuePage] = useState(1);
  const [queuePageSize, setQueuePageSize] = useState(20);
  const [expiryPage, setExpiryPage] = useState(1);
  const [expiryPageSize, setExpiryPageSize] = useState(20);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(null);
  const [review, setReview] = useState<DriverCompliancePayload | null>(null);
  const [expiry, setExpiry] = useState<ExpiryPayload | null>(null);
  const requestSeq = useRef(0);
  const hasLoadedRef = useRef(false);

  const loadExpiry = useCallback(async () => {
    try {
      const expiryResponse = await fetch("/api/admin/reports/document-expiry");
      const expiryPayload = await expiryResponse.json().catch(() => ({}));
      if (expiryResponse.ok) setExpiry(expiryPayload as ExpiryPayload);
    } catch {
      // Expiry alerts stay on the last successful load.
    }
  }, []);

  const load = useCallback(async () => {
    const requestId = ++requestSeq.current;
    if (!hasLoadedRef.current) setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        filter,
        documentType,
        queue,
        authority,
        queuePage: String(queuePage),
        queuePageSize: String(queuePageSize),
      });
      if (debouncedSearch.trim()) params.set("q", debouncedSearch.trim());
      if (selectedDriverId) params.set("driverId", selectedDriverId);

      const response = await fetch(`/api/admin/reports/ocr-extraction?${params.toString()}`);
      const payload = await response.json().catch(() => ({}));
      if (requestId !== requestSeq.current) return;
      if (!response.ok) {
        throw new Error(payload.error || `Failed to load extraction report (${response.status})`);
      }
      setData(payload as ReportPayload);
      setScanning(Boolean((payload as ReportPayload).scanJob?.running));
      hasLoadedRef.current = true;
    } catch (err) {
      if (requestId !== requestSeq.current) return;
      setError(err instanceof Error ? err.message : "Failed to load extraction report");
    } finally {
      if (requestId === requestSeq.current) setLoading(false);
    }
  }, [page, pageSize, filter, documentType, debouncedSearch, queue, authority, queuePage, queuePageSize, selectedDriverId]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("filter");
    const requestedQueue = params.get("queue");
    if (
      requested === "review" ||
      requested === "confirmed" ||
      requested === "mismatch" ||
      requested === "expired" ||
      requested === "expiring"
    ) {
      setFilter(requested);
    }
    if (
      requestedQueue === "check" ||
      requestedQueue === "ready" ||
      requestedQueue === "incomplete" ||
      requestedQueue === "expired" ||
      requestedQueue === "all"
    ) {
      setQueue(requestedQueue);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchValue), 250);
    return () => window.clearTimeout(timer);
  }, [searchValue]);

  useEffect(() => {
    void loadExpiry();
  }, [loadExpiry]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!data?.scanJob?.running) return;
    const timer = window.setInterval(() => {
      void load();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [data?.scanJob?.running, load]);

  useEffect(() => {
    if (data?.scanJob && !data.scanJob.running && scanning) {
      setScanning(false);
      void loadExpiry();
    }
  }, [data?.scanJob, scanning, loadExpiry]);

  const rows = data?.rows ?? [];
  const selectedIndex = rows.findIndex((row) => row.documentId === selectedId);
  const selectedRecord =
    review && selectedId
      ? review.documents.find((record) => record.documentId === selectedId) ?? null
      : null;
  const selectedDriverName =
    data?.queue.rows.find((row) => row.driverId === selectedDriverId)?.driverName ||
    rows.find((row) => row.driverId === selectedDriverId)?.driverName ||
    null;
  const selectedRow =
    selectedIndex >= 0
      ? rows[selectedIndex]
      : selectedRecord
        ? {
            driverId: selectedRecord.driverId,
            driverName: selectedDriverName,
            documentId: selectedRecord.documentId || "",
            entityType: selectedRecord.entityType,
            documentType: selectedRecord.documentType,
            status: selectedRecord.status,
            adminConfirmed: selectedRecord.adminConfirmed,
            confidence: selectedRecord.ocrConfidence,
            fileUrl: selectedRecord.fileUrl,
            mimeType: selectedRecord.mimeType,
            declaredExpiry: selectedRecord.declaredExpiry,
            expiryState: "valid" as const,
            extracted: {},
            declared: {},
            mismatchCount: 0,
            extractedCount: 0,
          }
        : null;

  useEffect(() => {
    if (!selectedDriverId || selectedId || rows.length === 0) return;
    const first =
      rows.find((row) => row.extractedCount > 0 && !row.adminConfirmed) || rows[0];
    if (first) void openRow(first);
  }, [selectedDriverId, selectedId, rows]);

  const expiryItems = useMemo(() => {
    if (!expiry) return [];
    const query = debouncedSearch.trim().toLowerCase();
    const allowedDrivers = new Set(data?.queue.driverIds ?? []);
    const showingExpiryList = queue === "expired" || filter === "expired" || filter === "expiring";
    return expiry.items.filter((item) => {
      if (!showingExpiryList) return false;
      if (filter === "expired" && item.expiryState !== "expired") return false;
      if (filter === "expiring" && item.expiryState !== "expiring") return false;
      if (documentType !== "all" && item.documentType !== documentType) return false;
      if (query && !item.driverName.toLowerCase().includes(query)) return false;
      if (
        filter !== "expired" &&
        filter !== "expiring" &&
        allowedDrivers.size > 0 &&
        !allowedDrivers.has(item.driverId)
      ) {
        return false;
      }
      if (selectedDriverId && item.driverId !== selectedDriverId) return false;
      return true;
    });
  }, [expiry, filter, debouncedSearch, documentType, queue, data?.queue.driverIds, selectedDriverId]);

  const pagedExpiryItems = useMemo(() => {
    const start = (expiryPage - 1) * expiryPageSize;
    return expiryItems.slice(start, start + expiryPageSize);
  }, [expiryItems, expiryPage, expiryPageSize]);

  async function openRow(row: ExtractionRow) {
    setSelectedDriverId(row.driverId);
    setSelectedId(row.documentId);
    setError(null);
    try {
      const response = await fetch(`/api/admin/drivers/${row.driverId}/document-compliance`);
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Failed to load document review");
      setReview(payload as DriverCompliancePayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load document review");
    }
  }

  async function scanAll() {
    setScanning(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        filter,
        documentType,
        queue,
        authority,
        queuePage: String(queuePage),
        queuePageSize: String(queuePageSize),
      });
      if (searchValue.trim()) params.set("q", searchValue.trim());
      if (selectedDriverId) params.set("driverId", selectedDriverId);
      const response = await fetch(`/api/admin/reports/ocr-extraction?${params.toString()}`, {
        method: "POST",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Scan failed");
      setData(payload as ReportPayload);
      hasLoadedRef.current = true;
      if (!(payload as ReportPayload).scanJob?.running) {
        setScanning(false);
        await loadExpiry();
      }
    } catch (err) {
      setScanning(false);
      setError(err instanceof Error ? err.message : "Scan failed");
    }
  }

  async function refreshAfterReview(driverId: string, nextFilter: FilterKey = filter) {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
      filter: nextFilter,
      documentType,
      queue,
      authority,
      queuePage: String(queuePage),
      queuePageSize: String(queuePageSize),
    });
    if (searchValue.trim()) params.set("q", searchValue.trim());
    params.set("driverId", driverId);
    const [reportResponse, reviewResponse, expiryResponse] = await Promise.all([
      fetch(`/api/admin/reports/ocr-extraction?${params.toString()}`),
      fetch(`/api/admin/drivers/${driverId}/document-compliance`),
      fetch("/api/admin/reports/document-expiry"),
    ]);
    const reportPayload = await reportResponse.json().catch(() => ({}));
    const reviewPayload = await reviewResponse.json().catch(() => ({}));
    const expiryPayload = await expiryResponse.json().catch(() => ({}));
    if (!reportResponse.ok) throw new Error(reportPayload.error || "Failed to reload extraction report");
    if (!reviewResponse.ok) throw new Error(reviewPayload.error || "Failed to reload document review");
    setData(reportPayload as ReportPayload);
    setReview(reviewPayload as DriverCompliancePayload);
    if (expiryResponse.ok) setExpiry(expiryPayload as ExpiryPayload);
    hasLoadedRef.current = true;
  }

  async function saveSelected(fields: Record<string, string | null>) {
    if (!selectedRecord?.documentId) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/admin/drivers/${selectedRecord.driverId}/document-compliance/fields`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            entityType: selectedRecord.entityType,
            documentId: selectedRecord.documentId,
            documentType: selectedRecord.documentType,
            fields,
          }),
        }
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Failed to save document fields");
      await refreshAfterReview(selectedRecord.driverId);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to save document fields";
      setError(message);
      throw err instanceof Error ? err : new Error(message);
    } finally {
      setSaving(false);
    }
  }

  async function confirmSelected() {
    if (!selectedRecord?.documentId) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/admin/drivers/${selectedRecord.driverId}/document-compliance/confirm`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            entityType: selectedRecord.entityType,
            documentId: selectedRecord.documentId,
            documentType: selectedRecord.documentType,
          }),
        }
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Confirm failed");
      setFilter("all");
      await refreshAfterReview(selectedRecord.driverId, "all");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Confirm failed";
      setError(message);
      throw err instanceof Error ? err : new Error(message);
    } finally {
      setSaving(false);
    }
  }

  async function scanSelected() {
    if (!selectedRecord?.documentId) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/admin/drivers/${selectedRecord.driverId}/document-compliance/ocr`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            entityType: selectedRecord.entityType,
            documentId: selectedRecord.documentId,
            documentType: selectedRecord.documentType,
          }),
        }
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Scan failed");
      await refreshAfterReview(selectedRecord.driverId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Scan failed");
    } finally {
      setSaving(false);
    }
  }

  const extractionColumns = useMemo(() => getExtractionColumns((row) => void openRow(row)), []);
  const queueColumns = useMemo(
    () =>
      getReviewQueueColumns((row) => {
        setSelectedDriverId(row.driverId);
        setPage(1);
        setSelectedId(null);
        setReview(null);
        if (!row.canReceiveJobs) {
          router.push(`/drivers?driver=${row.driverId}`);
        }
      }),
    [router]
  );
  const expiryColumns = useMemo(
    () =>
      getExpiryColumns((item) => {
        const row = rows.find((entry) => entry.documentId === item.documentId);
        if (row) {
          void openRow(row);
          return;
        }
        if (item.documentId) {
          void openRow({
            driverId: item.driverId,
            driverName: item.driverName,
            documentId: item.documentId,
            entityType: item.entityType,
            documentType: item.documentType,
            status: item.status,
            adminConfirmed: false,
            confidence: null,
            fileUrl: null,
            mimeType: null,
            declaredExpiry: item.expiryDate,
            expiryState: item.expiryState,
            extracted: {},
            declared: {},
            mismatchCount: 0,
            extractedCount: 0,
          });
          return;
        }
        router.push(`/drivers?driver=${item.driverId}`);
      }),
    [rows, router]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Document extraction"
        subtitle="Start with Needs checking. Ready to work means the driver can take jobs and has nothing left to confirm. Missing or expired documents stay in notify queues."
      />

      <div className="px-4 sm:px-6 md:px-8 space-y-6">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["check", "Needs checking"],
              ["ready", "Ready to work"],
              ["incomplete", "Missing documents"],
              ["expired", "Expired documents"],
              ["all", "All drivers"],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              type="button"
              variant={queue === key ? "default" : "outline"}
              onClick={() => {
                setQueue(key);
                setQueuePage(1);
                setPage(1);
                setExpiryPage(1);
                setSelectedDriverId(null);
                setSelectedId(null);
                setReview(null);
              }}
            >
              {label}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              ["all", "All authorities"],
              ["TfL", "TfL"],
              ["Hertsmere", "Hertsmere"],
              ["Castle Point", "Castle Point"],
              ["Other", "Other council"],
              ["unclear", "Needs authority check"],
              ["missing", "Authority not set"],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              type="button"
              variant={authority === key ? "default" : "outline"}
              onClick={() => {
                setAuthority(key);
                setQueuePage(1);
                setPage(1);
                setSelectedDriverId(null);
                setSelectedId(null);
                setReview(null);
              }}
            >
              {label}
            </Button>
          ))}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Input
            value={searchValue}
            onChange={(event) => {
              setSearchValue(event.target.value);
              setPage(1);
              setQueuePage(1);
              setExpiryPage(1);
            }}
            placeholder="Search driver…"
            className="sm:max-w-sm"
            autoComplete="off"
          />
          {selectedDriverId && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSelectedDriverId(null);
                setSelectedId(null);
                setReview(null);
              }}
            >
              Back to driver list
            </Button>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-destructive bg-destructive/10 p-4 text-sm text-destructive">
            {error}
          </div>
        )}

        {data?.queue && (
          <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-7">
            <Card>
              <CardHeader className="p-4">
                <CardTitle className="text-sm">Needs checking</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0 text-2xl font-bold">{data.queue.totals.needsChecking}</CardContent>
            </Card>
            <Card>
              <CardHeader className="p-4">
                <CardTitle className="text-sm">Ready to work</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0 text-2xl font-bold">{data.queue.totals.ready}</CardContent>
            </Card>
            <Card>
              <CardHeader className="p-4">
                <CardTitle className="text-sm">Missing documents</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0 text-2xl font-bold">{data.queue.totals.incomplete}</CardContent>
            </Card>
            <Card>
              <CardHeader className="p-4">
                <CardTitle className="text-sm">Expired documents</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0 text-2xl font-bold">{data.queue.totals.expired}</CardContent>
            </Card>
            <Card>
              <CardHeader className="p-4">
                <CardTitle className="text-sm">TfL</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0 text-2xl font-bold">{data.queue.totals.tfl}</CardContent>
            </Card>
            <Card>
              <CardHeader className="p-4">
                <CardTitle className="text-sm">Needs authority check</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0 text-2xl font-bold">{data.queue.totals.needsAuthority}</CardContent>
            </Card>
            <Card>
              <CardHeader className="p-4">
                <CardTitle className="text-sm">Docs to confirm</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0 text-2xl font-bold">{data.queue.totals.needsReview}</CardContent>
            </Card>
          </div>
        )}

        {queue === "incomplete" && (
          <div className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
            These drivers do not have a complete approved document set. Notify them to upload the missing files. Do not spend review time on one or two documents here.
          </div>
        )}

        {queue === "expired" && (
          <div className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
            These drivers have expired documents. Notify them to renew. Review the replacement after the new file is uploaded.
          </div>
        )}

        {!selectedDriverId && (
          <DataTableShell
            columns={queueColumns}
            rows={data?.queue.rows ?? []}
            totalRows={data?.queue.total ?? 0}
            isLoading={loading}
            page={queuePage}
            pageSize={queuePageSize}
            onPageChange={setQueuePage}
            onPageSizeChange={(size) => {
              setQueuePageSize(size);
              setQueuePage(1);
            }}
            emptyIcon={FileText}
            emptyTitle="No drivers in this queue"
            emptyDescription="No drivers match these work and authority filters."
          />
        )}

        {(queue === "expired" || filter === "expired" || filter === "expiring") && expiry && (
          <>
          <p className="text-sm text-muted-foreground">
            {filter === "expiring"
              ? `${expiry.expiringCount} document${expiry.expiringCount === 1 ? "" : "s"} expire within 30 days.`
              : `${expiry.expiredCount} expired document${expiry.expiredCount === 1 ? "" : "s"}.`}
          </p>
          <DataTableShell
            columns={expiryColumns}
            rows={pagedExpiryItems}
            totalRows={expiryItems.length}
            page={expiryPage}
            pageSize={expiryPageSize}
            onPageChange={setExpiryPage}
            onPageSizeChange={(size) => {
              setExpiryPageSize(size);
              setExpiryPage(1);
            }}
            emptyIcon={FileText}
            emptyTitle="No expiring documents"
            emptyDescription="No expired or expiring documents match these filters."
          />
          </>
        )}

        {selectedRow && selectedRecord && (
          <Card>
            <CardHeader>
              <CardTitle>Review document</CardTitle>
            </CardHeader>
            <CardContent>
              <ExtractionReviewPanel
                driverName={selectedRow.driverName}
                record={selectedRecord}
                phone={review?.phone}
                whatsappMessage={review?.whatsappMessage}
                notifyItems={review?.notifyItems}
                ocrEnabled={Boolean(review?.ocrEnabled)}
                isSaving={saving}
                hasPrevious={selectedIndex > 0}
                hasNext={selectedIndex >= 0 && selectedIndex < rows.length - 1}
                onPrevious={() => {
                  const previous = rows[selectedIndex - 1];
                  if (previous) void openRow(previous);
                }}
                onNext={() => {
                  const next = rows[selectedIndex + 1];
                  if (next) void openRow(next);
                }}
                onSave={saveSelected}
                onConfirm={confirmSelected}
                onScan={scanSelected}
              />
            </CardContent>
          </Card>
        )}

        {selectedDriverId && (
          <>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["all", "All documents"],
                  ["review", "Needs confirmation"],
                  ["mismatch", "Mismatches"],
                  ["expired", "Expired"],
                  ["expiring", "Expiring soon"],
                  ["confirmed", "Confirmed"],
                ] as const
              ).map(([key, label]) => (
                <Button
                  key={key}
                  type="button"
                  variant={filter === key ? "default" : "outline"}
                  onClick={() => {
                    setFilter(key);
                    setPage(1);
                    setSelectedId(null);
                  }}
                >
                  {label}
                </Button>
              ))}
            </div>
            <DataTableShell
              columns={extractionColumns}
              rows={rows}
              totalRows={data?.total ?? 0}
              isLoading={loading}
              page={page}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
              emptyIcon={FileText}
              emptyTitle="No documents for this driver"
              emptyDescription="No documents match these filters."
              filters={
                <Select
                  value={documentType}
                  onValueChange={(value) => {
                    setDocumentType(value);
                    setPage(1);
                    setExpiryPage(1);
                  }}
                >
                  <SelectTrigger className="w-full sm:w-[220px]">
                    <SelectValue placeholder="Document type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All document types</SelectItem>
                    {Object.entries(TYPE_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              }
              actions={
                <Button type="button" onClick={() => void scanAll()} disabled={scanning}>
                  {scanning
                    ? `Scanning in background${
                        data?.scanJob?.driversTotal
                          ? ` ${data.scanJob.driversDone}/${data.scanJob.driversTotal}`
                          : "..."
                      }`
                    : "Scan all documents"}
                </Button>
              }
            />
          </>
        )}
      </div>
    </div>
  );
}
