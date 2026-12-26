"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/common";
import { DataTableShell } from "@/components/table";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import type { ReportDefinition } from "@/lib/compliance/reports/catalog";
import { formatUkDateTime } from "@/lib/utils/uk-date";

export function ReportRunner({
  title,
  subtitle,
  category,
  initialReportId,
}: {
  title: string;
  subtitle: string;
  category?: string;
  initialReportId?: string;
}) {
  const [catalog, setCatalog] = useState<ReportDefinition[]>([]);
  const [reportId, setReportId] = useState(initialReportId || "");
  const [preset, setPreset] = useState("last_week");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [searchValue, setSearchValue] = useState("");
  const debouncedSearch = useDeferredValue(searchValue);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [keys, setKeys] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [periodLabel, setPeriodLabel] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/admin/reports/catalog")
      .then((response) => response.json())
      .then((payload) => {
        const reports = (payload.reports || []) as ReportDefinition[];
        const filtered = category ? reports.filter((item) => item.category === category) : reports;
        setCatalog(filtered);
        if (!reportId && filtered[0]) setReportId(filtered[0].id);
      });
  }, [category, reportId]);

  const query = useMemo(() => {
    const params = new URLSearchParams({
      reportId,
      page: String(page),
      pageSize: String(pageSize),
      q: debouncedSearch,
      preset,
    });
    if (preset === "custom") {
      if (from) params.set("from", from);
      if (to) params.set("to", to);
    }
    return params.toString();
  }, [reportId, page, pageSize, debouncedSearch, preset, from, to]);

  useEffect(() => {
    if (!reportId) return;
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/admin/reports/run?${query}`);
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "Failed to load report");
        if (!cancelled) {
          setRows(payload.rows || []);
          setHeaders(payload.headers || []);
          setKeys(payload.keys || []);
          setTotal(payload.total || 0);
          setGeneratedAt(payload.generatedAt || null);
          setPeriodLabel(`${payload.period?.from || "All"} → ${payload.period?.to || "All"}`);
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load report");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [query, reportId]);

  function exportUrl(format: string, official = false) {
    return `/api/admin/reports/export?${query}&format=${format}${official ? "&official=1" : ""}`;
  }

  async function saveVersion() {
    await fetch("/api/admin/reports/history", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reportId, preset, from, to, q: debouncedSearch }),
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader title={title} subtitle={subtitle} />
      <div className="px-4 sm:px-6 md:px-8 space-y-4">
        <div className="flex flex-wrap gap-2">
          <Select value={reportId} onValueChange={(value) => { setReportId(value); setPage(1); }}>
            <SelectTrigger className="w-[280px]"><SelectValue placeholder="Report" /></SelectTrigger>
            <SelectContent>
              {catalog.map((item) => (
                <SelectItem key={item.id} value={item.id}>{item.title}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={preset} onValueChange={setPreset}>
            <SelectTrigger className="w-[180px]"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="yesterday">Yesterday</SelectItem>
              <SelectItem value="this_week">This week</SelectItem>
              <SelectItem value="last_week">Last week</SelectItem>
              <SelectItem value="this_month">This month</SelectItem>
              <SelectItem value="last_month">Last month</SelectItem>
              <SelectItem value="this_year">This year</SelectItem>
              <SelectItem value="custom">Custom</SelectItem>
              <SelectItem value="all">All</SelectItem>
            </SelectContent>
          </Select>
          {preset === "custom" && (
            <>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </>
          )}
          <Button variant="outline" asChild><a href={exportUrl("csv")}>CSV</a></Button>
          <Button variant="outline" asChild><a href={exportUrl("xlsx")}>Excel</a></Button>
          <Button variant="outline" asChild><a href={exportUrl("pdf")}>PDF</a></Button>
          {(reportId === "tfl-weekly-drivers" || reportId === "tfl-weekly-vehicles") && (
            <Button variant="outline" asChild><a href={exportUrl("csv", true)}>TfL CSV</a></Button>
          )}
          <Button variant="outline" onClick={() => window.print()}>Print</Button>
          <Button onClick={() => void saveVersion()}>Save version</Button>
        </div>
        <p className="text-sm text-muted-foreground">
          Period {periodLabel}. Data freshness {generatedAt ? formatUkDateTime(generatedAt) : "—"}. Europe/London.
        </p>
        {error && <div className="rounded-lg border border-destructive bg-destructive/10 p-4 text-sm text-destructive">{error}</div>}
        <DataTableShell
          columns={keys.map((key, index) => ({
            key,
            header: headers[index] || key,
            cell: (row: Record<string, unknown>) => String(row[key] ?? "—"),
          }))}
          rows={rows}
          totalRows={total}
          isLoading={loading}
          searchValue={searchValue}
          onSearchChange={(value) => { setSearchValue(value); setPage(1); }}
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          emptyTitle="No report rows"
        />
      </div>
    </div>
  );
}
