"use client";

import { useDeferredValue, useEffect, useState, type ReactNode } from "react";
import { PageHeader } from "@/components/common";
import { DataTableShell } from "@/components/table";
import type { DataTableColumn } from "@/components/table/data-table";

export function RegisterTable<T extends Record<string, unknown>>({
  title,
  subtitle,
  endpoint,
  columns,
  extraParams,
  filters,
  actions,
  emptyTitle,
  onRowClick,
  refreshKey = 0,
}: {
  title: string;
  subtitle: string;
  endpoint: string;
  columns: DataTableColumn<T>[];
  extraParams?: Record<string, string>;
  filters?: ReactNode;
  actions?: ReactNode;
  emptyTitle: string;
  onRowClick?: (row: T) => void;
  refreshKey?: number;
}) {
  const [rows, setRows] = useState<T[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [searchValue, setSearchValue] = useState("");
  const debouncedSearch = useDeferredValue(searchValue);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const extraKey = JSON.stringify(extraParams || {});

  useEffect(() => {
    setPage(1);
  }, [refreshKey]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          page: String(page),
          pageSize: String(pageSize),
          q: debouncedSearch,
          ...(extraParams || {}),
        });
        const response = await fetch(`${endpoint}?${params}`);
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "Failed to load");
        if (!cancelled) {
          setRows((payload.rows || []) as T[]);
          setTotal(Number(payload.total || 0));
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [endpoint, page, pageSize, debouncedSearch, extraKey, refreshKey]);

  return (
    <div className="space-y-6">
      <PageHeader title={title} subtitle={subtitle} actions={actions} />
      <div className="px-4 sm:px-6 md:px-8 space-y-4">
        {error && (
          <div className="rounded-lg border border-destructive bg-destructive/10 p-4 text-sm text-destructive">
            {error}
          </div>
        )}
        <div
          onClick={(event) => {
            if (!onRowClick) return;
            const target = event.target as HTMLElement;
            if (target.closest("[data-row-action='true']")) return;
            const rowEl = target.closest("tr");
            if (!rowEl || rowEl.parentElement?.tagName !== "TBODY") return;
            const index = Array.from(rowEl.parentElement.children).indexOf(rowEl);
            if (rows[index]) onRowClick(rows[index]);
          }}
        >
          <DataTableShell
            columns={columns}
            rows={rows}
            totalRows={total}
            isLoading={loading}
            searchValue={searchValue}
            onSearchChange={(value) => {
              setSearchValue(value);
              setPage(1);
            }}
            searchPlaceholder="Search"
            filters={filters}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
            emptyTitle={emptyTitle}
            emptyDescription="No records match the current filters."
          />
        </div>
      </div>
    </div>
  );
}
