"use client";

import { useDeferredValue, useEffect, useState } from "react";
import Link from "next/link";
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
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const debounced = useDeferredValue(search);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState(50);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({
      all: "1",
      ...(debounced.trim() ? { q: debounced.trim() } : {}),
    });
    apiFetch(`/api/admin/academy/lessons?${params}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Unable to load lessons.");
        setRows(body.lessons ?? []);
        setShown(50);
        setTotal(body.total ?? (body.lessons ?? []).length);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [debounced]);

  return (
    <div className="academy-page">
      <div className="academy-page-head">
        <div>
          <h1 className="academy-studio-title">Lessons</h1>
          <p className="academy-studio-lead">Lessons stay on the course draft until you add them from Studio.</p>
        </div>
        <Link href="/academy/templates" className="academy-ghost-btn">
          Template gallery
        </Link>
      </div>
      <section className="academy-studio-card academy-stat-row">
        <div className="academy-stat-cell">
          <div>
            <span className="academy-studio-muted text-sm">Lessons</span>
            <strong>{loading ? "—" : total}</strong>
          </div>
        </div>
        <div className="academy-stat-cell">
          <div>
            <span className="academy-studio-muted text-sm">Templates ready</span>
            <strong>9</strong>
          </div>
        </div>
        <div className="academy-stat-cell">
          <div>
            <span className="academy-studio-muted text-sm">Locked templates</span>
            <strong>2</strong>
          </div>
        </div>
      </section>
      <div className="academy-studio-card academy-toolbar-card">
        <input
          className="h-11 w-full max-w-xl rounded-xl border bg-white px-3 text-sm"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search lessons"
        />
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {loading ? <p className="academy-studio-muted text-sm">Loading lessons…</p> : null}
      {!loading && rows.length === 0 ? (
        <div className="academy-studio-card academy-empty-card">
          <p className="font-semibold">No Academy lessons yet</p>
          <p className="academy-studio-muted text-sm">The Foundation draft currently has modules only. Add a lesson from Studio when you are ready.</p>
          <Link href="/academy/courses" className="academy-gold-btn w-fit">
            Open catalogue
          </Link>
        </div>
      ) : null}
      <div className="academy-list">
        {rows.slice(0, shown).map((row) => (
          <button key={row.id} type="button" className="academy-studio-card academy-list-row" onClick={() => router.push(`/academy/lessons/${row.id}`)}>
            <div>
              <p className="font-semibold">{row.title}</p>
              <p className="academy-studio-muted text-sm">
                {row.courseTitle} · {templateById(row.template as LessonTemplateId)?.title ?? "Lesson"}
              </p>
            </div>
            <span className="text-sm">{row.versionStatus}</span>
          </button>
        ))}
      </div>
      {rows.length > shown ? (
        <button type="button" className="academy-ghost-btn w-fit" onClick={() => setShown(shown + 50)}>
          Show more ({shown} of {rows.length})
        </button>
      ) : null}
    </div>
  );
}
