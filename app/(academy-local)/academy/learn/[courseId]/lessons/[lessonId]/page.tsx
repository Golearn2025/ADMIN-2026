"use client";

import { usePendingNavigation } from "@/components/academy/AcademySpinner";
import { useEffect, useState, useTransition } from "react";
import { useParams, useRouter } from "next/navigation";
import { AcademyLessonPlayer } from "@/components/academy/chauffeur";
import { apiFetch } from "@/lib/api/apiClient";
import type { PlayerLessonView, PracticeFeedbackView } from "@/lib/academy/contracts";

export default function LocalChauffeurLessonPage() {
  const params = useParams<{ courseId: string; lessonId: string }>();
  const router = useRouter();
  const navigation = usePendingNavigation(router.push);
  const [leaving, startLeaving] = useTransition();
  const [lesson, setLesson] = useState<PlayerLessonView | null>(null);

  useEffect(() => {
    apiFetch(`/api/admin/academy/player/${params.courseId}/lessons/${params.lessonId}`)
      .then(async (response) => {
        const body = await response.json();
        if (response.ok) setLesson(body);
      })
      .catch(() => undefined);
  }, [params.courseId, params.lessonId]);

  if (!lesson) {
    return <p className="p-6 text-sm text-[#756961]">Loading lesson…</p>;
  }

  return (
    <AcademyLessonPlayer
      key={lesson.id}
      lesson={lesson}
      navigating={navigation.target as "back" | "exit" | null}
      leaving={leaving}
      onBack={() => navigation.go(`/academy/learn/${params.courseId}`, "back")}
      onExit={() => navigation.go(`/academy/courses/${params.courseId}`, "exit")}
      onSubmitAnswer={async (answerId) => {
        const response = await apiFetch(
          `/api/admin/academy/player/${params.courseId}/lessons/${params.lessonId}`,
          { method: "POST", body: JSON.stringify({ answerId }) }
        );
        const body = (await response.json()) as PracticeFeedbackView & { error?: string };
        if (!response.ok) {
          return {
            correct: false,
            title: "Unable to check this reply",
            body: body.error || "Try again.",
            approvedReply: null,
          };
        }
        return body;
      }}
      onComplete={async (checkedItemIds) => {
        const response = await apiFetch(`/api/admin/academy/player/${params.courseId}/lessons/${params.lessonId}`, {
          method: "POST",
          body: JSON.stringify({ action: "complete", checkedItemIds: checkedItemIds ?? [] }),
        });
        if (!response.ok) throw new Error("The lesson could not be completed.");
        startLeaving(() => router.push(`/academy/learn/${params.courseId}`));
      }}
    />
  );
}
