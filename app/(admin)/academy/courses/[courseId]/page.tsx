"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronLeft, ChevronUp, Eye, GripVertical, Monitor, Smartphone, Tablet } from "lucide-react";
import { LessonEditorForm } from "@/components/academy/admin/LessonEditorForm";
import { useAcademyStudioChrome } from "@/components/academy/admin/AcademyStudioChrome";
import { AcademyDevicePreview, type AcademyPreviewDevice } from "@/components/academy/admin/AcademyDevicePreview";
import { AcademyPhoto, ACADEMY_PRESENTATION } from "@/components/academy/admin/AcademyMedia";
import { AcademyMediaField } from "@/components/academy/admin/AcademyMediaField";
import { AcademyCoursePlayer } from "@/components/academy/chauffeur";
import { apiFetch } from "@/lib/api/apiClient";
import type { CourseBuilderView, PlayerCourseView } from "@/lib/academy/contracts";
import { isImplementedLessonTemplate, templateById, type LessonTemplateId } from "@/lib/academy/templates";
import "@/components/academy/chauffeur/concept-c.css";

function CourseStudioInner() {
  const params = useParams<{ courseId: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const { setChrome } = useAcademyStudioChrome();
  const [data, setData] = useState<CourseBuilderView | null>(null);
  const [preview, setPreview] = useState<PlayerCourseView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(true);
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [openModules, setOpenModules] = useState<Record<string, boolean>>({});
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<AcademyPreviewDevice>("phone");
  const [form, setForm] = useState({
    title: "",
    description: "",
    category: "",
    audience: "vl_chauffeur",
    estimatedDurationMinutes: 20,
    required: true,
    language: "en-GB",
    coverMediaId: "",
  });
  const [coverPreview, setCoverPreview] = useState({
    src: null as string | null,
    alt: "",
    objectPosition: "50% 40%",
    durable: true,
  });
  const [moduleTitle, setModuleTitle] = useState("");
  const [addingModule, setAddingModule] = useState(false);
  const draftModuleId = search.get("moduleId") ?? "";
  const draftTemplateParam = search.get("template") ?? "";
  const draftTemplate = isImplementedLessonTemplate(draftTemplateParam) ? (draftTemplateParam as LessonTemplateId) : null;
  const unsavedDraft = Boolean(draftModuleId && draftTemplate);

  const applyBuilder = useCallback((body: CourseBuilderView) => {
    setData(body);
    setForm({
      title: body.course.title,
      description: body.course.description,
      category: body.course.category,
      audience: body.course.audience,
      estimatedDurationMinutes: body.course.estimatedDurationMinutes,
      required: body.course.required,
      language: body.course.language,
      coverMediaId: body.course.coverMediaId ?? "",
    });
    setCoverPreview({
      src: body.course.cover?.src ?? null,
      alt: body.course.cover?.alt ?? "",
      objectPosition: body.course.cover?.objectPosition ?? "50% 40%",
      durable: !body.course.coverMediaId || body.mediaLibrary.some((item) => item.id === body.course.coverMediaId),
    });
    setOpenModules((current) => {
      if (Object.keys(current).length) return current;
      return Object.fromEntries(body.modules.map((module, index) => [module.id, index === 0]));
    });
  }, []);

  const load = useCallback(async () => {
    const response = await apiFetch(`/api/admin/academy/courses/${params.courseId}`);
    const body = await response.json();
    if (!response.ok) {
      setError(body.error || "Unable to load course.");
      return;
    }
    applyBuilder(body);
    const previewResponse = await apiFetch(`/api/admin/academy/player/${params.courseId}`);
    const previewBody = await previewResponse.json();
    if (previewResponse.ok) setPreview(previewBody);
  }, [applyBuilder, params.courseId]);

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, [load]);

  const selectedLesson = useMemo(() => {
    if (!data || !selectedLessonId) return null;
    return data.modules.flatMap((module) => module.lessons).find((lesson) => lesson.id === selectedLessonId) ?? null;
  }, [data, selectedLessonId]);

  const saveCourse = useCallback(async () => {
    setSaving(true);
    setError(null);
    if (form.coverMediaId && !coverPreview.durable) {
      setSaving(false);
      setError("The selected cover can be previewed here. Saving a hosted cover waits for private Storage approval.");
      return;
    }
    const response = await apiFetch(`/api/admin/academy/courses/${params.courseId}`, {
      method: "PATCH",
      body: JSON.stringify({ ...form, coverMediaId: form.coverMediaId || null }),
    });
    const body = await response.json();
    setSaving(false);
    if (!response.ok) {
      setError(body.error || "Unable to save course.");
      return;
    }
    applyBuilder(body);
    setSaved(true);
  }, [applyBuilder, coverPreview.durable, form, params.courseId]);
  const saveCourseRef = useRef(saveCourse);
  saveCourseRef.current = saveCourse;

  useEffect(() => {
    if (unsavedDraft && draftModuleId) {
      setOpenModules((current) => ({ ...current, [draftModuleId]: true }));
    }
  }, [draftModuleId, unsavedDraft]);

  useEffect(() => {
    setChrome({
      saved: unsavedDraft ? false : saved,
      saving,
      canEdit: Boolean(data?.canEdit),
      onSave: unsavedDraft
        ? undefined
        : () => {
            void saveCourseRef.current();
          },
      onSettings: () => setSettingsOpen((value) => !value),
    });
    return () => setChrome({ saved: true, saving: false, canEdit: false });
  }, [data?.canEdit, saved, saving, setChrome, unsavedDraft]);

  function leaveUnsavedDraft() {
    router.replace(`/academy/courses/${params.courseId}`);
  }

  async function addModule() {
    if (!moduleTitle.trim()) return;
    const response = await apiFetch(`/api/admin/academy/courses/${params.courseId}/modules`, {
      method: "POST",
      body: JSON.stringify({ title: moduleTitle.trim(), summary: "" }),
    });
    const body = await response.json();
    if (!response.ok) {
      setError(body.error || "Unable to add module.");
      return;
    }
    setModuleTitle("");
    setAddingModule(false);
    applyBuilder(body);
    setSaved(false);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="academy-toolbar-row">
        <div className="flex items-center gap-3">
          <button type="button" className="academy-icon-btn" onClick={() => router.push("/academy/courses")} aria-label="Back to catalogue">
            <ChevronLeft size={16} />
          </button>
          <h1 className="text-xl font-bold">{data?.course.title ?? "Academy Studio"}</h1>
          <span className="academy-draft-pill">{data?.course.versionStatus ?? "draft"}</span>
        </div>
        <Link href={`/academy/courses/${params.courseId}/preview`} className="academy-ghost-btn">
          <Eye size={16} /> Preview as chauffeur
        </Link>
      </div>
      {error ? <p className="px-5 py-2 text-sm text-destructive">{error}</p> : null}
      {settingsOpen && data ? (
        <div className="grid gap-3 border-b border-[#e8e4dc] bg-[#faf9f7] p-5 md:grid-cols-2">
          <input className="h-10 rounded-md border px-3 text-sm" value={form.title} onChange={(event) => { setForm({ ...form, title: event.target.value }); setSaved(false); }} />
          <input className="h-10 rounded-md border px-3 text-sm" value={form.category} onChange={(event) => { setForm({ ...form, category: event.target.value }); setSaved(false); }} />
          <textarea className="min-h-20 rounded-md border px-3 py-2 text-sm md:col-span-2" value={form.description} onChange={(event) => { setForm({ ...form, description: event.target.value }); setSaved(false); }} />
          <div className="md:col-span-2">
            <AcademyMediaField
              label="Course cover"
              mediaId={form.coverMediaId}
              src={coverPreview.src}
              alt={coverPreview.alt}
              objectPosition={coverPreview.objectPosition}
              durable={coverPreview.durable}
              disabled={!data.canEdit}
              onChange={(next) => {
                setForm((current) => ({ ...current, coverMediaId: next.mediaId }));
                setCoverPreview({
                  src: next.src,
                  alt: next.alt,
                  objectPosition: next.objectPosition,
                  durable: next.durable,
                });
                setSaved(false);
              }}
            />
          </div>
        </div>
      ) : null}
      <div className="academy-studio-workspace">
        <aside className="academy-curriculum">
          <div className="mb-3 flex items-center justify-between px-1">
            <h2 className="text-base">
              Curriculum <span className="academy-studio-muted font-medium">{data?.modules.length ?? 0} modules</span>
            </h2>
            <button type="button" className="academy-icon-btn" onClick={() => setAddingModule((value) => !value)} aria-label="Add module">
              +
            </button>
          </div>
          <div>
            {(data?.modules ?? []).map((module, index) => (
              <div key={module.id} className="academy-module" data-open={openModules[module.id] ? "true" : "false"}>
                <button
                  type="button"
                  className="academy-module-toggle"
                  onClick={() => setOpenModules((current) => ({ ...current, [module.id]: !current[module.id] }))}
                >
                  <span className="academy-module-index">{String(index + 1).padStart(2, "0")}</span>
                  <span className="academy-module-title">{module.title.replace(/^\d+\s/, "")}</span>
                  <span className="academy-module-count">{module.lessons.length} {module.lessons.length === 1 ? "lesson" : "lessons"}</span>
                  {openModules[module.id] ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>
                {openModules[module.id] ? (
                  <div className="space-y-1 pb-2">
                    {module.lessons.length === 0 ? <p className="academy-studio-muted px-3 py-1 text-sm">No lessons yet.</p> : null}
                    {module.lessons.map((lesson) => (
                      <button
                        key={lesson.id}
                        type="button"
                        className="academy-lesson-item"
                        data-selected={selectedLessonId === lesson.id ? "true" : "false"}
                        onClick={() => setSelectedLessonId(lesson.id)}
                      >
                        <GripVertical size={12} className="text-[#b7b1a6]" />
                        {lesson.title}
                        <span className="academy-studio-muted ml-auto text-sm">{templateById(lesson.template)?.title}</span>
                      </button>
                    ))}
                    <Link
                      href={`/academy/templates?courseId=${params.courseId}&moduleId=${module.id}`}
                      className="block px-3 py-1 text-sm font-semibold text-[#967232]"
                    >
                      + Add lesson
                    </Link>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
          {addingModule ? (
            <div className="mt-3 flex gap-2">
              <input
                className="h-10 flex-1 rounded-md border px-3 text-sm"
                value={moduleTitle}
                onChange={(event) => setModuleTitle(event.target.value)}
                placeholder="New module title"
              />
              <button type="button" className="academy-ghost-btn" onClick={addModule} disabled={!data?.canEdit}>
                Add
              </button>
            </div>
          ) : (
            <button type="button" className="academy-ghost-btn mt-4 w-full" onClick={() => setAddingModule(true)} disabled={!data?.canEdit}>
              + Add module
            </button>
          )}
        </aside>
        <section className="academy-editor">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-base">Lesson editor</h2>
            {selectedLesson ? (
              <span className="academy-ghost-btn">{templateById(selectedLesson.template)?.title}</span>
            ) : null}
          </div>
          {unsavedDraft && draftTemplate ? (
            <LessonEditorForm
              draft={{
                courseId: params.courseId,
                moduleId: draftModuleId,
                template: draftTemplate,
              }}
              variant="studio"
              onCancel={leaveUnsavedDraft}
              onSaved={(view) => {
                setSelectedLessonId(view.lesson.id);
                router.replace(`/academy/courses/${params.courseId}`);
                load().catch(() => undefined);
              }}
            />
          ) : selectedLesson ? (
            <LessonEditorForm lessonId={selectedLesson.id} variant="studio" onSaved={() => load().catch(() => undefined)} />
          ) : (
            <div className="academy-editor-empty academy-studio-card p-4">
              <div className="academy-editor-empty-photo academy-photo-frame">
                <AcademyPhoto {...ACADEMY_PRESENTATION.foundation} />
              </div>
              <div className="grid gap-3">
                <p className="academy-studio-kicker">Draft curriculum</p>
                <h3 className="academy-editorial text-[24px] leading-tight">{data?.course.title ?? "Course draft"}</h3>
                <p className="academy-studio-muted text-sm">
                  {data?.modules.length ?? 0} modules · {data?.course.lessonCount ?? 0} lessons. Select a module, then add the first lesson. No lesson content is invented for this draft.
                </p>
                {(data?.modules[0] ? (
                  <Link
                    href={`/academy/templates?courseId=${params.courseId}&moduleId=${data.modules[0].id}`}
                    className="academy-gold-btn w-fit"
                  >
                    Add first lesson
                  </Link>
                ) : null)}
              </div>
            </div>
          )}
        </section>
        <aside className="academy-preview-pane">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-base">Live preview</h2>
            <div className="flex gap-1">
              <button type="button" className="academy-icon-btn" data-active={previewDevice === "phone" ? "true" : "false"} onClick={() => setPreviewDevice("phone")} aria-label="Phone preview">
                <Smartphone size={14} />
              </button>
              <button type="button" className="academy-icon-btn" data-active={previewDevice === "tablet" ? "true" : "false"} onClick={() => setPreviewDevice("tablet")} aria-label="Tablet preview">
                <Tablet size={14} />
              </button>
              <button type="button" className="academy-icon-btn" data-active={previewDevice === "desktop" ? "true" : "false"} onClick={() => setPreviewDevice("desktop")} aria-label="Desktop preview">
                <Monitor size={14} />
              </button>
            </div>
          </div>
          <div className="academy-device-single">
            {preview ? (
              <AcademyDevicePreview device={previewDevice} active>
                <AcademyCoursePlayer
                  course={preview}
                  onOpenLesson={(lessonId) => router.push(`/academy/learn/${params.courseId}/lessons/${lessonId}`)}
                />
              </AcademyDevicePreview>
            ) : (
              <p className="p-4 text-sm text-[#716e68]">Loading preview…</p>
            )}
          </div>
          <p className="academy-studio-muted mt-3 text-center text-sm">Preview only. No completion credit.</p>
        </aside>
      </div>
    </div>
  );
}

export default function CourseStudioPage() {
  return (
    <Suspense fallback={<p className="p-6 text-sm">Loading Studio…</p>}>
      <CourseStudioInner />
    </Suspense>
  );
}
