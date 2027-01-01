"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, X } from "lucide-react";
import { useAcademyStudioChrome } from "@/components/academy/admin/AcademyStudioChrome";
import { TEMPLATE_GALLERY_TITLES, TemplateCardPreview } from "@/components/academy/admin/TemplateCardPreview";
import { apiFetch } from "@/lib/api/apiClient";
import { LESSON_TEMPLATES, type LessonTemplateId } from "@/lib/academy/templates";

function TemplateGalleryInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { setChrome } = useAcademyStudioChrome();
  const courseId = params.get("courseId");
  const moduleId = params.get("moduleId");
  const [selected, setSelected] = useState<LessonTemplateId>("interactive_scenario");
  const [error, setError] = useState<string | null>(null);
  const [courseTitle, setCourseTitle] = useState("Academy");
  const [moduleTitle, setModuleTitle] = useState("Add lesson");
  const current = useMemo(() => LESSON_TEMPLATES.find((item) => item.id === selected) ?? LESSON_TEMPLATES[0], [selected]);

  useEffect(() => {
    setChrome({
      saved: true,
      saving: false,
      canEdit: Boolean(courseId),
      onSettings: courseId ? () => router.push(`/academy/courses/${courseId}`) : undefined,
    });
    return () => setChrome({ saved: true, saving: false, canEdit: false });
  }, [courseId, router, setChrome]);

  useEffect(() => {
    if (!courseId) return;
    apiFetch(`/api/admin/academy/courses/${courseId}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) return;
        setCourseTitle(body.course?.title ?? "Academy");
        const found = (body.modules ?? []).find((module: { id: string; title: string }) => module.id === moduleId);
        if (found) setModuleTitle(found.title.replace(/^\d+\s/, ""));
      })
      .catch(() => undefined);
  }, [courseId, moduleId]);

  function useTemplate() {
    if (!current.implemented) return;
    if (!courseId || !moduleId) {
      setError("Open the gallery from a Studio module to add a lesson.");
      return;
    }
    router.push(`/academy/courses/${courseId}?moduleId=${encodeURIComponent(moduleId)}&template=${encodeURIComponent(current.id)}`);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#faf9f7]">
      <div className="flex items-center justify-between border-b border-[#e8e4dc] px-6 py-3 text-sm">
        <p className="academy-studio-muted">
          {courseTitle} / {moduleTitle} / Add lesson
        </p>
        <button
          type="button"
          className="academy-icon-btn"
          onClick={() => (courseId ? router.push(`/academy/courses/${courseId}`) : router.back())}
          aria-label="Close template gallery"
        >
          <X size={16} />
        </button>
      </div>
      <div className="space-y-5 p-6">
        <h1 className="academy-studio-title">Choose a lesson template</h1>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <div className="academy-template-grid">
          {LESSON_TEMPLATES.map((item) => (
            <button
              key={item.id}
              type="button"
              className="academy-studio-card academy-template-card"
              data-selected={selected === item.id ? "true" : "false"}
              data-locked={item.implemented ? "false" : "true"}
              onClick={() => item.implemented && setSelected(item.id)}
              disabled={!item.implemented}
            >
              {selected === item.id && item.implemented ? (
                <span className="academy-template-check">
                  <Check size={13} />
                </span>
              ) : null}
              <TemplateCardPreview id={item.id} />
              <p className="mt-3 font-semibold">{TEMPLATE_GALLERY_TITLES[item.id]}</p>
            </button>
          ))}
          <div className="academy-studio-card academy-template-card academy-template-empty">+</div>
        </div>
      </div>
      <div className="mt-auto flex items-center justify-between border-t border-[#e8e4dc] bg-white px-6 py-4">
        <p className="font-semibold">{TEMPLATE_GALLERY_TITLES[current.id]}</p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="academy-outline-btn"
            onClick={() => (courseId ? router.push(`/academy/courses/${courseId}`) : router.back())}
          >
            Cancel
          </button>
          <button type="button" className="academy-primary-btn" onClick={useTemplate} disabled={!current.implemented}>
            Use template →
          </button>
        </div>
      </div>
    </div>
  );
}

export default function TemplateGalleryPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm">Loading templates…</p>}>
      <TemplateGalleryInner />
    </Suspense>
  );
}
