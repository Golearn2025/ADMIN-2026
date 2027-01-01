"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, GraduationCap, Layers, Library } from "lucide-react";
import { PageHeader, StatCard } from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader
        title="Vantage Academy"
        subtitle="Academy catalogue on the existing Admin database. Driver and learner activation stays off."
        actions={
          data?.courses[0] ? (
            <Button asChild>
              <Link href={`/academy/courses/${data.courses[0].id}`}>Open course</Link>
            </Button>
          ) : (
            <Button asChild>
              <Link href="/academy/courses">Create course</Link>
            </Button>
          )
        }
      />
      <div className="space-y-6 px-4 py-6 sm:px-6 md:px-8">
        {loading ? <p className="text-sm text-muted-foreground">Loading Academy overview…</p> : null}
        {error ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm text-destructive">{error}</p>
            <Button variant="outline" onClick={load}>
              Retry
            </Button>
          </div>
        ) : null}
        {!loading && !error && (data?.courses.length ?? 0) === 0 ? (
          <p className="text-sm text-muted-foreground">No Academy courses yet.</p>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard title="Courses" value={data?.courseCount ?? "—"} icon={BookOpen} />
          <StatCard title="Draft versions" value={data?.draftCount ?? "—"} icon={Layers} />
          <StatCard title="Lessons" value={data?.lessonCount ?? "—"} icon={GraduationCap} />
          <StatCard
            title="Lesson templates"
            value={data ? `${data.templateImplementedCount}/${data.templateTotalCount}` : "—"}
            icon={Library}
          />
        </div>
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Courses</h2>
          <div className="space-y-2">
            {(data?.courses ?? []).map((course) => (
              <Link
                key={course.id}
                href={`/academy/courses/${course.id}`}
                className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3"
              >
                <div>
                  <p className="font-medium">{course.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {course.lessonCount} lessons · version {course.versionNumber}
                  </p>
                </div>
                <Badge variant="outline">{course.versionStatus}</Badge>
              </Link>
            ))}
          </div>
        </section>
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Deferred</h2>
          <ul className="space-y-2 text-sm text-muted-foreground">
            {(data?.deferred ?? []).map((item) => (
              <li key={item.id}>
                <span className="font-medium text-foreground">{item.title}.</span> {item.reason}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
