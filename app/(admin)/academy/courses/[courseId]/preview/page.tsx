"use client";

import { usePendingNavigation } from "@/components/academy/AcademySpinner";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AcademyDevicePreview, type AcademyPreviewDevice } from "@/components/academy/admin/AcademyDevicePreview";
import { Monitor, Smartphone, Tablet } from "lucide-react";
import { useAcademyStudioChrome } from "@/components/academy/admin/AcademyStudioChrome";
import { AcademyCoursePlayer, AcademyLessonPlayer } from "@/components/academy/chauffeur";
import { apiFetch } from "@/lib/api/apiClient";
import type { PlayerCourseView, PlayerLessonView } from "@/lib/academy/contracts";
import "@/components/academy/chauffeur/concept-c.css";

export default function CoursePreviewPage() {
  const params = useParams<{ courseId: string }>();
  const router = useRouter();
  const navigation = usePendingNavigation(router.push);
  const { setChrome } = useAcademyStudioChrome();
  const [course, setCourse] = useState<PlayerCourseView | null>(null);
  const [lesson, setLesson] = useState<PlayerLessonView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewDevice, setPreviewDevice] = useState<AcademyPreviewDevice>("phone");
  const [previewSurface, setPreviewSurface] = useState<"home" | "lesson">("home");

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
    if (new URLSearchParams(window.location.search).get("view") === "lesson") setPreviewSurface("lesson");
  }, []);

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
      pending={navigation.target} onOpenLesson={(lessonId, source) => navigation.go(`/academy/learn/${params.courseId}/lessons/${lessonId}`, source)}
    />
  ) : (
    <p className="p-6 text-sm text-[#716e68]">Loading preview…</p>
  );

  return (
    <div className="academy-page bg-[#f3f0ea] px-4 py-6">
      <p className="text-center text-sm text-[#716e68]">My Academy preview. Opening lessons does not award completion credit.</p>
      {error ? <p className="text-center text-sm text-destructive">{error}</p> : null}
      <div className="flex justify-center gap-2">
        <button type="button" className="academy-icon-btn" data-active={previewDevice === "phone" ? "true" : "false"} onClick={() => setPreviewDevice("phone")} aria-label="Phone preview">
          <Smartphone size={16} />
        </button>
        <button type="button" className="academy-icon-btn" data-active={previewDevice === "tablet" ? "true" : "false"} onClick={() => setPreviewDevice("tablet")} aria-label="Tablet preview">
          <Tablet size={16} />
        </button>
        <button type="button" className="academy-icon-btn" data-active={previewDevice === "desktop" ? "true" : "false"} onClick={() => setPreviewDevice("desktop")} aria-label="Desktop preview">
          <Monitor size={16} />
        </button>
      </div>
      <div className="flex justify-center gap-2">
        <button type="button" className="academy-ghost-btn" onClick={() => setPreviewSurface("home")}>
          Course home
        </button>
        <a href={`/academy/courses/${params.courseId}/programme/learn`} className="academy-ghost-btn">Full course preview</a>
        <button type="button" className="academy-ghost-btn" onClick={() => setPreviewSurface("lesson")}>
          Lesson
        </button>
      </div>
      <div className="academy-device-single">
        <AcademyDevicePreview device={previewDevice} active>
          {previewSurface === "home" ? (
            home
          ) : lesson ? (
            <AcademyLessonPlayer
              lesson={lesson}
              onBack={() => setPreviewSurface("home")}
              navigating={navigation.target === "exit" ? "exit" : null}
              onExit={() => navigation.go(`/academy/courses/${params.courseId}`, "exit")}
              onSubmitAnswer={() => ({
                correct: false,
                title: "Preview only",
                body: "Preview answers are not saved and do not award completion credit.",
                approvedReply: null,
              })}
              onComplete={() => undefined}
            />
          ) : (
            <div className="academy-c academy-c-phone p-6">
              <h1>Lesson preview</h1>
              <p className="support">This draft has no lessons yet. Add a lesson in Studio to preview it here.</p>
            </div>
          )}
        </AcademyDevicePreview>
      </div>
    </div>
  );
}
