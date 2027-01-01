"use client";

import { useParams } from "next/navigation";
import { LessonEditorForm } from "@/components/academy/admin/LessonEditorForm";

export default function LessonBuilderPage() {
  const params = useParams<{ lessonId: string }>();
  return (
    <div className="flex flex-1 flex-col">
      <h1 className="academy-studio-title mb-5">Lesson editor</h1>
      <div className="academy-studio-card mx-auto w-full max-w-3xl p-5">
        <LessonEditorForm lessonId={params.lessonId} />
      </div>
    </div>
  );
}
