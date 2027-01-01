"use client";

import { useDeferredValue, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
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
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const debounced = useDeferredValue(search);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({
      page: "1",
      pageSize: "50",
      ...(debounced.trim() ? { q: debounced.trim() } : {}),
    });
    apiFetch(`/api/admin/academy/lessons?${params}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Unable to load lessons.");
        setRows(body.lessons ?? []);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [debounced]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="academy-studio-title">Lessons</h1>
        <a href="/academy/templates" className="academy-ghost-btn">
          Template gallery
        </a>
      </div>
      <input
        className="h-11 w-full max-w-xl rounded-xl border bg-white px-3 text-sm"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search lessons"
      />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {loading ? <p className="academy-studio-muted text-sm">Loading lessons…</p> : null}
      {!loading && rows.length === 0 ? (
        <div className="academy-studio-card p-6">
          <p className="font-semibold">No Academy lessons yet</p>
          <p className="academy-studio-muted mt-1 text-sm">The Foundation draft currently has modules only. Add a lesson from Studio when you are ready.</p>
        </div>
      ) : null}
      <div className="space-y-2">
        {rows.map((row) => (
          <button key={row.id} type="button" className="academy-studio-card flex w-full items-center justify-between p-4 text-left" onClick={() => router.push(`/academy/lessons/${row.id}`)}>
            <div>
              <p className="font-semibold">{row.title}</p>
              <p className="academy-studio-muted text-sm">
                {row.courseTitle} · {templateById(row.template as LessonTemplateId)?.title ?? "Lesson"}
              </p>
            </div>
            <span className="text-xs">{row.versionStatus}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
