"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen } from "lucide-react";
import { PageHeader } from "@/components/common";
import { DataTableShell } from "@/components/table";
import type { DataTableColumn } from "@/components/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/apiClient";
import type { CourseListItem } from "@/lib/academy/contracts";

export default function AcademyCoursesPage() {
  const router = useRouter();
  const [rows, setRows] = useState<CourseListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const debounced = useDeferredValue(search);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState("New local course");
  const [error, setError] = useState<string | null>(null);

  function load() {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
      ...(debounced.trim() ? { q: debounced.trim() } : {}),
    });
    apiFetch(`/api/admin/academy/courses?${params}`)
      .then(async (response) => {
        const body = await response.json();
        if (response.status === 401 || response.status === 403) {
          setError("You do not have permission to view Academy courses.");
          return;
        }
        if (!response.ok) {
          setError(body.error || "Unable to load courses.");
          return;
        }
        setRows(body.courses ?? []);
        setTotal(body.total ?? 0);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, debounced]);

  const columns = useMemo<DataTableColumn<CourseListItem>[]>(
    () => [
      { key: "title", header: "Course", cell: (row) => row.title },
      { key: "category", header: "Category", cell: (row) => row.category },
      {
        key: "status",
        header: "Status",
        cell: (row) => <Badge variant="outline">{row.versionStatus}</Badge>,
      },
      { key: "lessons", header: "Lessons", cell: (row) => row.lessonCount },
      {
        key: "required",
        header: "Requirement",
        cell: (row) => (row.required ? "Required" : "Optional"),
      },
    ],
    []
  );

  async function createCourse() {
    setCreating(true);
    setError(null);
    const response = await apiFetch("/api/admin/academy/courses", {
      method: "POST",
      body: JSON.stringify({ title: newTitle }),
    });
    const body = await response.json();
    setCreating(false);
    if (!response.ok) {
      setError(body.error || "Unable to create course.");
      return;
    }
    router.push(`/academy/courses/${body.course.id}`);
  }

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader
        title="Courses"
        subtitle="Local course catalogue. Production publishing is disabled."
        actions={
          <Button variant="outline" onClick={() => router.push("/academy")}>
            Back to overview
          </Button>
        }
      />
      <div className="space-y-4 px-4 py-6 sm:px-6 md:px-8">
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
            value={newTitle}
            onChange={(event) => setNewTitle(event.target.value)}
            aria-label="New course title"
          />
          <Button onClick={createCourse} disabled={creating}>
            Create new course
          </Button>
        </div>
        <DataTableShell
          columns={columns}
          rows={rows}
          totalRows={total}
          isLoading={loading}
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search courses"
          page={page}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          emptyIcon={BookOpen}
          emptyTitle="No local courses"
          emptyDescription="The local demonstration catalogue is empty."
          onRowClick={(row) => router.push(`/academy/courses/${row.id}`)}
        />
      </div>
    </div>
  );
}
