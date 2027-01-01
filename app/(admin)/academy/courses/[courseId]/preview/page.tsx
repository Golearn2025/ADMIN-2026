"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AcademyDevicePreview } from "@/components/academy/admin/AcademyDevicePreview";
import { useAcademyStudioChrome } from "@/components/academy/admin/AcademyStudioChrome";
import { AcademyCoursePlayer, AcademyLessonPlayer } from "@/components/academy/chauffeur";
import { apiFetch } from "@/lib/api/apiClient";
import type { PlayerCourseView, PlayerLessonView } from "@/lib/academy/contracts";
import "@/components/academy/chauffeur/concept-c.css";

export default function CoursePreviewPage() {
  const params = useParams<{ courseId: string }>();
  const router = useRouter();
  const { setChrome } = useAcademyStudioChrome();
  const [course, setCourse] = useState<PlayerCourseView | null>(null);
  const [lesson, setLesson] = useState<PlayerLessonView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setChrome({
      saved: true,
      saving: false,
      canEdit: false,
      onSettings: () => router.push(`/academy/courses/${params.courseId}`),
    });
    return () => setChrome({ saved: true, saving: false, canEdit: false });
  }, [params.courseId, router, setChrome]);

  useEffect(() => {
    apiFetch(`/api/admin/academy/player/${params.courseId}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Unable to load preview.");
        setCourse(body);
        const firstLesson = (body.modules ?? []).flatMap((module: { lessons: Array<{ id: string }> }) => module.lessons)[0];
        if (!firstLesson) return;
        const lessonResponse = await apiFetch(`/api/admin/academy/player/${params.courseId}/lessons/${firstLesson.id}`);
        const lessonBody = await lessonResponse.json();
        if (lessonResponse.ok) setLesson(lessonBody);
      })
      .catch((err: Error) => setError(err.message));
  }, [params.courseId]);

  const home = course ? (
    <AcademyCoursePlayer
      course={course}
      onOpenLesson={(lessonId) => router.push(`/academy/learn/${params.courseId}/lessons/${lessonId}`)}
    />
  ) : (
    <p className="p-6 text-sm text-[#716e68]">Loading preview…</p>
  );

  return (
    <div className="academy-page bg-[#f3f0ea] px-4 py-6">
      <p className="text-center text-sm text-[#716e68]">My Academy preview. Opening lessons does not award completion credit.</p>
      {error ? <p className="text-center text-sm text-destructive">{error}</p> : null}
      <div className="academy-device-trio">
        <AcademyDevicePreview device="phone" active>{home}</AcademyDevicePreview>
        <AcademyDevicePreview device="tablet">{home}</AcademyDevicePreview>
        <AcademyDevicePreview device="desktop">{home}</AcademyDevicePreview>
      </div>
      <div className="academy-device-trio mt-8">
        <AcademyDevicePreview device="phone">
          {lesson ? (
            <AcademyLessonPlayer
              lesson={lesson}
              onBack={() => undefined}
              onExit={() => router.push(`/academy/courses/${params.courseId}`)}
              onSubmitAnswer={async () => ({
                correct: false,
                title: "Preview only",
                body: "Preview answers are not saved and do not award completion credit.",
                approvedReply: null,
              })}
              onComplete={async () => undefined}
            />
          ) : (
            <div className="academy-c academy-c-phone p-6">
              <h1>Lesson preview</h1>
              <p className="support">This draft has no lessons yet. Add a lesson in Studio to preview it here.</p>
            </div>
          )}
        </AcademyDevicePreview>
        <AcademyDevicePreview device="phone">
          <div className="academy-c academy-c-phone">
            <div className="academy-c-shell">
              <h1>My awards</h1>
              <div className="academy-c-award-card">
                <p className="academy-c-award-kicker">Certificate of Completion</p>
                <p className="support">Certificate presentation stays locked. No award is issued from preview.</p>
              </div>
            </div>
          </div>
        </AcademyDevicePreview>
      </div>
    </div>
  );
}
