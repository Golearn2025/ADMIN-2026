"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, FileText, Layers, Play, Users } from "lucide-react";
import { AcademyPhoto, ACADEMY_PRESENTATION } from "@/components/academy/admin/AcademyMedia";
import { apiFetch } from "@/lib/api/apiClient";
import type { OverviewView } from "@/lib/academy/contracts";

export default function AcademyOverviewPage() {
  const [data, setData] = useState<OverviewView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  function load() {
    setLoading(true);
    setError(null);
    apiFetch("/api/admin/academy/overview")
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Unable to load Academy overview.");
        setData(body);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  const course = data?.courses[0];
  const modulesReady = (course?.moduleCount ?? 0) > 0;
  const lessonsReady = (course?.lessonCount ?? 0) > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="academy-studio-title">Academy overview</h1>
        <Link href="/academy/courses" className="academy-gold-btn">
          + New course
        </Link>
      </div>
      {loading ? <p className="academy-studio-muted text-sm">Loading Academy overview…</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <section className="academy-studio-card academy-stat-row">
        <div className="academy-stat-cell">
          <Layers size={22} strokeWidth={1.6} />
          <div>
            <span className="academy-studio-muted text-sm">Courses</span>
            <strong>{data?.courseCount ?? "—"}</strong>
          </div>
        </div>
        <div className="academy-stat-cell">
          <FileText size={22} strokeWidth={1.6} />
          <div>
            <span className="academy-studio-muted text-sm">Drafts</span>
            <strong>{data?.draftCount ?? "—"}</strong>
          </div>
        </div>
        <div className="academy-stat-cell">
          <Play size={22} strokeWidth={1.6} />
          <div>
            <span className="academy-studio-muted text-sm">Lessons</span>
            <strong>{data?.lessonCount ?? "—"}</strong>
          </div>
        </div>
        <div className="academy-stat-cell">
          <Users size={22} strokeWidth={1.6} />
          <div>
            <span className="academy-studio-muted text-sm">Enrolled learners</span>
            <strong>{data?.enrolmentCount ?? "—"}</strong>
          </div>
        </div>
      </section>
      {course ? (
        <section>
          <h2 className="mb-3 text-xl">Continue editing</h2>
          <div className="academy-studio-card academy-continue">
            <div className="academy-continue-photo">
              <AcademyPhoto {...ACADEMY_PRESENTATION.foundation} />
            </div>
            <div className="flex flex-col justify-center gap-3 p-7">
              <span className="academy-draft-pill w-fit">Draft</span>
              <h2 className="academy-editorial text-[30px] leading-tight">{course.title}</h2>
              <p className="academy-studio-muted text-sm">
                {course.moduleCount} modules · {course.lessonCount} lessons · Version {course.versionNumber}
              </p>
              <Link href={`/academy/courses/${course.id}`} className="academy-gold-btn w-fit">
                Open Studio →
              </Link>
            </div>
          </div>
        </section>
      ) : null}
      <section className="academy-split">
        <div className="academy-studio-card p-5">
          <h2 className="mb-4 text-xl">Next steps</h2>
          <ul className="space-y-3 text-sm">
            <li className="academy-step">
              <span className="academy-step-mark" data-done={(data?.courseCount ?? 0) > 0 ? "true" : "false"}>
                {(data?.courseCount ?? 0) > 0 ? <Check size={13} /> : null}
              </span>
              Create course
            </li>
            <li className="academy-step">
              <span className="academy-step-mark" data-done={modulesReady ? "true" : "false"}>
                {modulesReady ? <Check size={13} /> : null}
              </span>
              Add modules
            </li>
            <li className="flex items-center justify-between gap-3">
              <span className="academy-step">
                <span className="academy-step-mark" data-done={lessonsReady ? "true" : "false"}>
                  {lessonsReady ? <Check size={13} /> : null}
                </span>
                Add your first lesson
              </span>
              {course ? (
                <Link href={`/academy/courses/${course.id}`} aria-label="Open Studio to add a lesson">
                  →
                </Link>
              ) : null}
            </li>
          </ul>
        </div>
        <div className="academy-studio-card p-5">
          <h2 className="mb-4 text-xl">Recent activity</h2>
          {(data?.recentActivity ?? []).length === 0 ? (
            <p className="academy-studio-muted text-sm">No Academy activity recorded yet.</p>
          ) : (
            <ul className="space-y-3 text-sm">
              {(data?.recentActivity ?? []).map((item) => (
                <li key={item.id} className="flex items-center gap-3">
                  <FileText size={16} strokeWidth={1.6} />
                  {item.label}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
