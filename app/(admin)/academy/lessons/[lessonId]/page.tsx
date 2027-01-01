"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AcademyLivePreview, type LessonPreviewState } from "@/components/academy/admin/AcademyLivePreview";
import { LessonEditorForm } from "@/components/academy/admin/LessonEditorForm";
import { apiFetch } from "@/lib/api/apiClient";
import type { PlayerCourseView } from "@/lib/academy/contracts";
import "@/components/academy/chauffeur/concept-c.css";

export default function LessonBuilderPage() {
  const { lessonId } = useParams<{ lessonId: string }>();
  const router = useRouter();
  const [lesson, setLesson] = useState<LessonPreviewState | null>(null);
  const [course, setCourse] = useState<PlayerCourseView | null>(null);
  const [version, setVersion] = useState(0);
  const courseId = lesson?.context.courseId;

  useEffect(() => {
    if (!courseId) return;
    apiFetch(`/api/admin/academy/player/${courseId}`)
      .then(async (response) => response.ok && setCourse(await response.json()))
      .catch(() => undefined);
  }, [courseId, version]);

  return (
    <div className="flex flex-1 flex-col">
      <h1 className="academy-studio-title mb-5">Edit lesson</h1>
      <div className="academy-lesson-page">
        <LessonEditorForm key={lessonId} lessonId={lessonId} onPreview={setLesson} onSaved={() => setVersion((n) => n + 1)} onCancel={() => router.push("/academy/lessons")} />
        <aside className="academy-preview-pane" aria-label="Live preview">
          <AcademyLivePreview key={lessonId} course={course} lesson={lesson} editing onOpenLesson={(id) => id !== lessonId && router.push(`/academy/lessons/${id}`)} />
        </aside>
      </div>
    </div>
  );
}
