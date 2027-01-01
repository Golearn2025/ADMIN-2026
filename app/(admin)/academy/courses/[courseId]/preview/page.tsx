"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/common";
import { AcademyCoursePlayer } from "@/components/academy/chauffeur";
import { apiFetch } from "@/lib/api/apiClient";
import type { PlayerCourseView } from "@/lib/academy/contracts";
import "@/components/academy/chauffeur/concept-c.css";

export default function CoursePreviewPage() {
  const params = useParams<{ courseId: string }>();
  const router = useRouter();
  const [course, setCourse] = useState<PlayerCourseView | null>(null);
  const [error, setError] = useState<string | null>(null);

  function load() {
    setError(null);
    apiFetch(`/api/admin/academy/player/${params.courseId}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Unable to load preview.");
        setCourse(body);
      })
      .catch((err: Error) => setError(err.message));
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.courseId]);

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader
        title="Course preview"
        subtitle="Preview only. Opening lessons does not change learner records or award completion credit."
      />
      {error ? (
        <div className="flex flex-wrap items-center gap-2 px-4 py-4">
          <p className="text-sm text-destructive">{error}</p>
          <button type="button" className="text-sm underline" onClick={load}>
            Retry
          </button>
        </div>
      ) : null}
      {!course && !error ? <p className="px-4 py-4 text-sm text-muted-foreground">Loading preview…</p> : null}
      {course ? (
        <div className="bg-[#faf9f7] py-4">
          <AcademyCoursePlayer
            course={course}
            onOpenLesson={(lessonId) => router.push(`/academy/learn/${params.courseId}/lessons/${lessonId}`)}
          />
        </div>
      ) : null}
    </div>
  );
}
