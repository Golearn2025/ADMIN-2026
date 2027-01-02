"use client";

import { AcademyButton } from "@/components/academy/AcademySpinner";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LayoutGrid, List, MoreHorizontal, Pencil, Search } from "lucide-react";
import { AcademyCourseCover, AcademyPhoto, ACADEMY_PRESENTATION } from "@/components/academy/admin/AcademyMedia";
import { apiFetch } from "@/lib/api/apiClient";
import type { CourseListItem } from "@/lib/academy/contracts";

const IDEAS = [
  { title: "Airport Meet & Greet", photo: ACADEMY_PRESENTATION.airport },
  { title: "VIP Discretion", photo: ACADEMY_PRESENTATION.interior },
  { title: "Event Chauffeuring", photo: ACADEMY_PRESENTATION.event },
];

export default function AcademyCoursesPage() {
  const router = useRouter();
  const [rows, setRows] = useState<CourseListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const debounced = useDeferredValue(search);
  const [status, setStatus] = useState("");
  const [view, setView] = useState<"grid" | "list">("list");
  const [creating, setCreating] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  function load() {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({
      page: "1",
      pageSize: "20",
      ...(debounced.trim() ? { q: debounced.trim() } : {}),
      ...(status ? { status } : {}),
    });
    apiFetch(`/api/admin/academy/courses?${params}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) {
          setError(body.error || "Unable to load courses.");
          return;
        }
        setRows(body.courses ?? []);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced, status]);

  const visible = useMemo(() => rows, [rows]);

  async function createCourse() {
    if (!draftTitle.trim()) {
      setError("Enter a course title before creating a draft.");
      return;
    }
    setCreating(true);
    setError(null);
    let response: Response;
    let body;
    try {
      response = await apiFetch("/api/admin/academy/courses", {
        method: "POST",
        body: JSON.stringify({ title: draftTitle.trim(), moduleTitle: "Module 1" }),
      });
      body = await response.json();
    } catch {
      setError("Unable to create course. Please try again.");
      return;
    } finally {
      setCreating(false);
    }
    if (!response.ok) {
      setError(body.error || "Unable to create course.");
      return;
    }
    router.push(`/academy/courses/${body.course.id}`);
  }

  return (
    <div className="academy-page">
      <div className="academy-page-head">
        <h1 className="academy-studio-title">Course catalogue</h1>
        <button type="button" className="academy-gold-btn" onClick={() => setShowCreate((value) => !value)}>
          + New course
        </button>
      </div>
      {showCreate ? (
        <div className="academy-studio-card flex flex-wrap gap-2 p-4">
          <input
            className="h-10 min-w-[220px] flex-1 rounded-md border px-3 text-sm"
            value={draftTitle}
            onChange={(event) => setDraftTitle(event.target.value)}
            placeholder="New course title"
            aria-label="New course title"
          />
          <AcademyButton loading={creating} className="academy-gold-btn" onClick={createCourse} disabled={creating}>
            Create draft
          </AcademyButton>
        </div>
      ) : null}
      <div className="academy-catalogue-toolbar">
        <label className="academy-search">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#716e68]" size={16} />
          <input
            className="h-11 w-full rounded-xl border bg-white pl-9 pr-3 text-sm"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search courses"
          />
        </label>
        <select className="h-11 rounded-xl border bg-white px-3 text-sm" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="published">Published</option>
        </select>
        <button type="button" className="academy-icon-btn" data-active={view === "grid" ? "true" : "false"} onClick={() => setView("grid")} aria-label="Grid view">
          <LayoutGrid size={16} />
        </button>
        <button type="button" className="academy-icon-btn" data-active={view === "list" ? "true" : "false"} onClick={() => setView("list")} aria-label="List view">
          <List size={16} />
        </button>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {loading ? <p className="academy-studio-muted text-sm">Loading catalogue…</p> : null}
      <section className="space-y-3">
        <h2 className="text-xl">Your courses</h2>
        <div className={view === "grid" ? "academy-course-grid" : "space-y-3"}>
          {visible.map((course) => (
            <article key={course.id} className={`academy-studio-card ${view === "list" ? "academy-course-row" : ""}`}>
              <div className="academy-course-hero academy-photo-frame">
                <AcademyCourseCover cover={course.cover} />
              </div>
              <div className="flex flex-col justify-center gap-2 p-4">
                <span className="academy-draft-pill w-fit">
                  {course.versionStatus === "draft" ? "Draft" : course.versionStatus}
                </span>
                <p className="academy-studio-kicker">{course.category}</p>
                <h3 className="academy-editorial text-[28px] leading-tight">{course.title}</h3>
                <p className="academy-studio-muted text-sm">
                  {course.moduleCount} modules · {course.lessonCount} lessons · {course.language === "en-GB" ? "English (UK)" : course.language}
                </p>
                <span className="academy-required-pill w-fit">{course.required ? "Required" : "Optional"}</span>
                <div className="flex flex-wrap gap-2">
                  <Link href={`/academy/courses/${course.id}`} className="academy-ghost-btn">
                    <Pencil size={14} /> Edit in Studio
                  </Link>
                  <Link href={`/academy/courses/${course.id}`} className="academy-icon-btn" aria-label="More course actions">
                    <MoreHorizontal size={16} />
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
        {!loading && visible.length === 0 ? <p className="academy-studio-muted text-sm">The Academy catalogue is empty.</p> : null}
      </section>
      <section className="space-y-2">
        <h2 className="text-xl">Course ideas</h2>
        <p className="academy-studio-muted text-sm">Start from a suggested outline</p>
        <div className="academy-idea-grid">
          {IDEAS.map((idea) => (
            <article key={idea.title} className="academy-studio-card academy-idea-card">
              <div className="academy-idea-photo academy-photo-frame">
                <AcademyPhoto {...idea.photo} />
              </div>
              <div className="academy-idea-footer">
                <p className="font-semibold">{idea.title}</p>
                <button
                  type="button"
                  className="academy-plus-btn"
                  onClick={() => {
                    setDraftTitle(idea.title);
                    setShowCreate(true);
                  }}
                  aria-label={`Prepare ${idea.title} as a new draft title`}
                >
                  +
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
