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

  useEffect(() => {
    apiFetch(`/api/admin/academy/player/${params.courseId}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Unable to load preview.");
        setCourse(body);
      })
      .catch((err: Error) => setError(err.message));
  }, [params.courseId]);

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader
        title="Course preview"
        subtitle="This preview uses the same structured lesson data as the local chauffeur journey."
      />
      {error ? <p className="px-4 py-4 text-sm text-destructive">{error}</p> : null}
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
