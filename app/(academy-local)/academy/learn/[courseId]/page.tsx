"use client";

import { usePendingNavigation } from "@/components/academy/AcademySpinner";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { AcademyCoursePlayer } from "@/components/academy/chauffeur";
import { apiFetch } from "@/lib/api/apiClient";
import type { PlayerCourseView } from "@/lib/academy/contracts";

export default function LocalChauffeurCoursePage() {
  const params = useParams<{ courseId: string }>();
  const router = useRouter();
  const navigation = usePendingNavigation(router.push);
  const [course, setCourse] = useState<PlayerCourseView | null>(null);

  useEffect(() => {
    apiFetch(`/api/admin/academy/player/${params.courseId}`)
      .then(async (response) => {
        const body = await response.json();
        if (response.ok) setCourse(body);
      })
      .catch(() => undefined);
  }, [params.courseId]);

  if (!course) {
    return <p className="p-6 text-sm text-[#756961]">Loading Academy journey…</p>;
  }

  return (
    <AcademyCoursePlayer
      course={course}
      pending={navigation.target} onOpenLesson={(lessonId, source) => navigation.go(`/academy/learn/${params.courseId}/lessons/${lessonId}`, source)}
    />
  );
}
