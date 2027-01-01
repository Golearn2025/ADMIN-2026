"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { GraduationCap } from "lucide-react";
import { PageHeader } from "@/components/common";
import { DataTableShell } from "@/components/table";
import type { DataTableColumn } from "@/components/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/apiClient";
import { templateById, type LessonTemplateId } from "@/lib/academy/templates";

type LessonRow = {
  id: string;
  title: string;
  template: string;
  minutes: number;
  courseTitle: string;
  versionStatus: string;
};

export default function AcademyLessonsPage() {
  const router = useRouter();
  const [rows, setRows] = useState<LessonRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const debounced = useDeferredValue(search);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [error, setError] = useState<string | null>(null);

  function load() {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
      ...(debounced.trim() ? { q: debounced.trim() } : {}),
    });
    apiFetch(`/api/admin/academy/lessons?${params}`)
      .then(async (response) => {
        const body = await response.json();
        if (response.status === 401 || response.status === 403) {
          setError("You do not have permission to view Academy lessons.");
          return;
        }
        if (!response.ok) {
          setError(body.error || "Unable to load lessons.");
          return;
        }
        setRows(body.lessons ?? []);
        setTotal(body.total ?? 0);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, debounced]);

  const columns = useMemo<DataTableColumn<LessonRow>[]>(
    () => [
      { key: "title", header: "Lesson", cell: (row) => row.title },
      { key: "course", header: "Course", cell: (row) => row.courseTitle },
      {
        key: "template",
        header: "Template",
        cell: (row) => templateById(row.template as LessonTemplateId)?.title ?? "Lesson",
      },
      { key: "minutes", header: "Minutes", cell: (row) => row.minutes },
      { key: "status", header: "Version", cell: (row) => <Badge variant="outline">{row.versionStatus}</Badge> },
    ],
    []
  );

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader title="Lessons" subtitle="Open a lesson to edit structured Academy content." />
      <div className="space-y-4 px-4 py-6 sm:px-6 md:px-8">
        {error ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm text-destructive">{error}</p>
            <Button variant="outline" onClick={load}>
              Retry
            </Button>
          </div>
        ) : null}
        <DataTableShell
          columns={columns}
          rows={rows}
          totalRows={total}
          isLoading={loading}
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search lessons"
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          emptyIcon={GraduationCap}
          emptyTitle="No Academy lessons"
          emptyDescription="Create a lesson from the course builder."
          onRowClick={(row) => router.push(`/academy/lessons/${row.id}`)}
        />
      </div>
    </div>
  );
}
