"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Users } from "lucide-react";
import { PageHeader } from "@/components/common";
import { DataTableShell } from "@/components/table";
import type { DataTableColumn } from "@/components/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/apiClient";

type LearnerRow = {
  id: string;
  kind: "driver" | "learner";
  displayName: string;
  status: string;
  linkedDriverName: string | null;
  openEnrolments: number;
  completedEnrolments: number;
};

export default function AcademyLearnersPage() {
  const router = useRouter();
  const [rows, setRows] = useState<LearnerRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [permission, setPermission] = useState(false);
  const [search, setSearch] = useState("");
  const debounced = useDeferredValue(search);
  const [kind, setKind] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [displayName, setDisplayName] = useState("New external learner");
  const [creating, setCreating] = useState(false);

  function load() {
    setLoading(true);
    setError(null);
    setPermission(false);
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
      ...(debounced.trim() ? { q: debounced.trim() } : {}),
      ...(kind ? { kind } : {}),
    });
    apiFetch(`/api/admin/academy/learners?${params}`)
      .then(async (response) => {
        const body = await response.json();
        if (response.status === 401 || response.status === 403) {
          setPermission(true);
          return;
        }
        if (!response.ok) throw new Error(body.error || "Unable to load learners.");
        setRows(body.learners ?? []);
        setTotal(body.total ?? 0);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, debounced, kind]);

  const columns = useMemo<DataTableColumn<LearnerRow>[]>(
    () => [
      { key: "name", header: "Name", cell: (row) => row.displayName },
      {
        key: "kind",
        header: "Identity",
        cell: (row) => <Badge variant="outline">{row.kind === "driver" ? "VL driver" : "External learner"}</Badge>,
      },
      { key: "status", header: "Status", cell: (row) => row.status },
      { key: "linked", header: "Linked driver", cell: (row) => row.linkedDriverName ?? "—" },
      { key: "open", header: "Open enrolments", cell: (row) => row.openEnrolments },
      { key: "done", header: "Completed", cell: (row) => row.completedEnrolments },
    ],
    []
  );

  async function createLearner() {
    setCreating(true);
    setError(null);
    const response = await apiFetch("/api/admin/academy/learners", {
      method: "POST",
      body: JSON.stringify({ displayName }),
    });
    const body = await response.json();
    setCreating(false);
    if (!response.ok) {
      setError(body.error || "Unable to create learner.");
      return;
    }
    router.push(`/academy/learners/${body.id}`);
  }

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader
        title="Learners"
        subtitle="VL drivers keep their existing identity. External learners stay on Academy learner records."
      />
      <div className="space-y-4 px-4 py-6 sm:px-6 md:px-8">
        {permission ? <p className="text-sm text-destructive">You do not have permission to view Academy learners.</p> : null}
        {error ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm text-destructive">{error}</p>
            <Button variant="outline" onClick={load}>
              Retry
            </Button>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <input
            className="h-10 min-w-[220px] flex-1 rounded-md border border-input bg-background px-3 text-sm"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            aria-label="New learner name"
          />
          <Button onClick={createLearner} disabled={creating}>
            Create external learner
          </Button>
          <select
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
            value={kind}
            onChange={(event) => {
              setKind(event.target.value);
              setPage(1);
            }}
            aria-label="Filter identity"
          >
            <option value="">All identities</option>
            <option value="driver">VL drivers</option>
            <option value="learner">External learners</option>
          </select>
        </div>
        <DataTableShell
          columns={columns}
          rows={rows}
          totalRows={total}
          isLoading={loading}
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search learners"
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          emptyIcon={Users}
          emptyTitle="No Academy learners"
          emptyDescription="Create an external learner or wait for VL drivers to appear from existing identities."
          onRowClick={(row) => router.push(`/academy/learners/${row.id}`)}
        />
      </div>
    </div>
  );
}
