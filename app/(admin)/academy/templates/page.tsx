"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, Lock, X } from "lucide-react";
import { useAcademyStudioChrome } from "@/components/academy/admin/AcademyStudioChrome";
import { TEMPLATE_GALLERY_TITLES, TEMPLATE_GALLERY_USES, TemplateCardPreview } from "@/components/academy/admin/TemplateCardPreview";
import { apiFetch } from "@/lib/api/apiClient";
import { LESSON_TEMPLATES, type LessonTemplateId } from "@/lib/academy/templates";

function TemplateGalleryInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { setChrome } = useAcademyStudioChrome();
  const courseId = params.get("courseId");
  const moduleId = params.get("moduleId");
  const [selected, setSelected] = useState<LessonTemplateId>("text");
  const [courseTitle, setCourseTitle] = useState("Course");
  const [moduleTitle, setModuleTitle] = useState("Module");
  const ready = Boolean(courseId && moduleId);
  const back = courseId ? `/academy/courses/${courseId}` : "/academy/courses";

  useEffect(() => {
    setChrome({ saved: true, saving: false, canEdit: Boolean(courseId) });
  }, [courseId, setChrome]);

  useEffect(() => {
    if (!courseId) return;
    apiFetch(`/api/admin/academy/courses/${courseId}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) return;
        setCourseTitle(body.course?.title ?? "Course");
        const found = (body.modules ?? []).find((module: { id: string; title: string }) => module.id === moduleId);
        if (found) setModuleTitle(found.title.replace(/^\d+\s/, ""));
      })
      .catch(() => undefined);
  }, [courseId, moduleId]);

  function openTemplate(id: LessonTemplateId) {
    if (!courseId || !moduleId) return;
    router.push(`/academy/courses/${courseId}?moduleId=${encodeURIComponent(moduleId)}&template=${encodeURIComponent(id)}`);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#faf9f7]">
      <div className="flex items-center justify-between border-b border-[#e8e4dc] px-6 py-3 text-sm">
        <p className="academy-studio-muted">{ready ? `${courseTitle} / ${moduleTitle} / Add lesson` : "Lesson templates"}</p>
        <Link href={back} className="academy-icon-btn" aria-label="Close template gallery">
          <X size={16} />
        </Link>
      </div>
      <div className="space-y-5 p-6">
        <div>
          <h1 className="academy-studio-title">Choose a lesson template</h1>
          <p className="academy-studio-lead">Pick the layout that best suits what you want to teach. The examples are for illustration only.</p>
        </div>
        {ready ? null : (
          <p className="academy-notice">To add a lesson, <Link className="academy-link" href="/academy/courses">open a course</Link> and choose a module.</p>
        )}
        {courseId ? (
          <p className="academy-notice">
            Final assessment and certificate are managed in the course programme.{" "}
            <Link className="academy-link" href={`/academy/courses/${courseId}/programme/assessment`}>Open assessment</Link>{" · "}
            <Link className="academy-link" href={`/academy/courses/${courseId}/programme/certificate`}>Open certificate</Link>
          </p>
        ) : null}
        <div className="academy-template-grid">
          {LESSON_TEMPLATES.map((item) => (
            <button
              key={item.id}
              type="button"
              className="academy-studio-card academy-template-card"
              data-selected={selected === item.id ? "true" : "false"}
              data-locked={item.implemented ? "false" : "true"}
              aria-pressed={selected === item.id}
              onClick={() => item.implemented && setSelected(item.id)}
              onDoubleClick={() => item.implemented && openTemplate(item.id)}
              disabled={!item.implemented}
            >
              {selected === item.id ? (
                <span className="academy-template-check"><Check size={13} /></span>
              ) : null}
              <TemplateCardPreview id={item.id} />
              <span className="academy-template-name">
                {TEMPLATE_GALLERY_TITLES[item.id]}
                {item.implemented ? null : <span className="academy-tag"><Lock size={11} /> Locked</span>}
              </span>
              <span className="academy-hint">{TEMPLATE_GALLERY_USES[item.id]}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="academy-gallery-bar">
        <p className="font-semibold">{TEMPLATE_GALLERY_TITLES[selected]}</p>
        <div className="academy-actions">
          <Link href={back} className="academy-outline-btn">Cancel</Link>
          {ready ? (
            <button type="button" className="academy-primary-btn" onClick={() => openTemplate(selected)}>Use template →</button>
          ) : null}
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
