"use client";

import { Suspense, useEffect } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";

function NewLessonRedirectInner() {
  const params = useParams<{ courseId: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const moduleId = search.get("moduleId") ?? "";
  const template = search.get("template") ?? "";

  useEffect(() => {
    if (moduleId && template) {
      router.replace(`/academy/courses/${params.courseId}?moduleId=${encodeURIComponent(moduleId)}&template=${encodeURIComponent(template)}`);
      return;
    }
    router.replace(`/academy/courses/${params.courseId}`);
  }, [moduleId, params.courseId, router, template]);

  return <p className="p-6 text-sm">Opening the unsaved lesson editor…</p>;
}

export default function NewLessonPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm">Loading lesson editor…</p>}>
      <NewLessonRedirectInner />
    </Suspense>
  );
}
