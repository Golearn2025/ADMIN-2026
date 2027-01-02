"use client";

import { AcademyButton } from "@/components/academy/AcademySpinner";
import { AcademyLink } from "@/components/academy/AcademyLink";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronLeft, ChevronUp, ClipboardCheck, Eye, Upload, Images, Plus } from "lucide-react";
import { confirmDiscard, LessonEditorForm, useUnsavedWarning } from "@/components/academy/admin/LessonEditorForm";
import { useAcademyStudioChrome } from "@/components/academy/admin/AcademyStudioChrome";
import { AcademyLivePreview, type LessonPreviewState } from "@/components/academy/admin/AcademyLivePreview";
import { AcademyCourseCover } from "@/components/academy/admin/AcademyMedia";
import { AcademyMediaField } from "@/components/academy/admin/AcademyMediaField";
import { Field } from "@/components/academy/admin/lesson-editors";
import { TEMPLATE_GALLERY_TITLES } from "@/components/academy/admin/TemplateCardPreview";
import { apiFetch } from "@/lib/api/apiClient";
import type { CourseBuilderView, PlayerCourseView } from "@/lib/academy/contracts";
import { MEDIA_UNAVAILABLE_MESSAGE, mediaChoiceFromView, mediaViewFromChoice, type LessonMediaChoice } from "@/lib/academy/lesson-draft";
import { findPreparedLesson, findSavedPreparedLesson, preparedLessonDraft } from "@/lib/academy/content/prepared-lessons";
import { parseStoredMediaUrl } from "@/lib/academy/media-library/framing";
import { isImplementedLessonTemplate, isProgrammeTemplate } from "@/lib/academy/templates";
import "@/components/academy/chauffeur/concept-c.css";

type CourseSettings = { revision?: string; title: string; description: string; category: string; cover: LessonMediaChoice };

function settingsFrom(body: CourseBuilderView): CourseSettings {
  const { course } = body;
  return { revision: course.revision, title: course.title, description: course.description, category: course.category, cover: mediaChoiceFromView(course.coverMediaId, course.cover) };
}

const cleanTitle = (title: string) => title.replace(/^\d+\s/, "");

function CourseStudioInner() {
  const { courseId } = useParams<{ courseId: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const { setChrome } = useAcademyStudioChrome();
  const [data, setData] = useState<CourseBuilderView | null>(null);
  const [preview, setPreview] = useState<PlayerCourseView | null>(null);
  const [lessonPreview, setLessonPreview] = useState<LessonPreviewState | null>(null);
  const [lessonDirty, setLessonDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<CourseSettings | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(() => search.get("lesson"));
  const [openModules, setOpenModules] = useState<Record<string, boolean>>({});
  const [targetModule, setTargetModule] = useState("");
  const [moduleTitle, setModuleTitle] = useState("");
  const [addingModule, setAddingModule] = useState(false);
  const preparedKey = search.get("prepared") ?? "";
  const prepared = findPreparedLesson(preparedKey, courseId);
  const draftModuleId = prepared?.moduleId ?? search.get("moduleId") ?? "";
  const templateParam = prepared?.template ?? search.get("template") ?? "";
  const draftTemplate = draftModuleId && isImplementedLessonTemplate(templateParam) ? templateParam : null;
  const settingsDirty = Boolean(data && settings && JSON.stringify(settings) !== JSON.stringify(settingsFrom(data)));
  const anyDirty = lessonDirty || settingsDirty;
  useUnsavedWarning(settingsDirty);

  const load = useCallback(async () => {
    const response = await apiFetch(`/api/admin/academy/courses/${courseId}`);
    const body: CourseBuilderView & { error?: string } = await response.json();
    if (!response.ok) {
      setError(body.error || "This course could not be loaded.");
      return;
    }
    setData(body);
    setOpenModules((current) =>
      Object.keys(current).length ? current : Object.fromEntries(body.modules.map((module, index) => [module.id, search.get("lesson") ? module.lessons.some((lesson) => lesson.id === search.get("lesson")) : index === 0]))
    );
    const previewResponse = await apiFetch(`/api/admin/academy/player/${courseId}`);
    if (previewResponse.ok) setPreview(await previewResponse.json());
  }, [courseId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
  }, [load]);

  useEffect(() => {
    if (draftModuleId) setOpenModules((current) => ({ ...current, [draftModuleId]: true }));
  }, [draftModuleId]);

  useEffect(() => {
    setChrome({
      saved: !anyDirty && !draftTemplate,
      saving,
      canEdit: Boolean(data?.canEdit),
      onSettings: data
        ? () => {
            if (settings) {
              if (settingsDirty && !confirmDiscard()) return;
              setSettings(null);
            } else {
              setSettingsError(null);
              setSettings(settingsFrom(data));
            }
          }
        : undefined,
    });
    return () => setChrome({ saved: true, saving: false, canEdit: false });
  }, [anyDirty, data, draftTemplate, saving, setChrome, settings, settingsDirty]);

  const draftModule = data?.modules.find((module) => module.id === draftModuleId) ?? null;
  // Reopening a prepared link after saving shows the saved lesson.
  const savedPrepared = prepared && draftModule ? findSavedPreparedLesson(prepared, draftModule.lessons) : null;
  const selectedLesson = savedPrepared ?? data?.modules.flatMap((module) => module.lessons).find((lesson) => lesson.id === selectedLessonId) ?? null;
  const creating = Boolean(draftTemplate && draftModule && !savedPrepared);
  const editing = creating || Boolean(selectedLesson);
  const editorKey = creating ? `new-${draftModuleId}-${draftTemplate}-${preparedKey}` : selectedLesson?.id ?? "none";
  const activeModule = creating ? draftModule : data?.modules.find((module) => module.id === selectedLesson?.moduleId);
  const activeTemplate = (lessonPreview?.draft.template ?? (creating ? draftTemplate : selectedLesson?.template)) || null;

  function leave() {
    router.replace(`/academy/courses/${courseId}`);
  }

  function openLesson(id: string) {
    if (id === selectedLesson?.id && !creating) return;
    if (lessonDirty && !confirmDiscard()) return;
    const template = data?.modules.flatMap((module) => module.lessons).find((lesson) => lesson.id === id)?.template;
    if (isProgrammeTemplate(template)) {
      if (settingsDirty && !confirmDiscard()) return;
      router.push(`/academy/courses/${courseId}/programme/${template === "final_assessment" ? "assessment" : "certificate"}?source=course`);
      return;
    }
    setLessonPreview(null);
    setSelectedLessonId(id);
    const owner = data?.modules.find((module) => module.lessons.some((lesson) => lesson.id === id));
    if (owner) setOpenModules((current) => ({ ...current, [owner.id]: true }));
    if (creating || savedPrepared) leave();
  }

  function closeEditor() {
    setLessonPreview(null);
    setSelectedLessonId(null);
    if (creating || savedPrepared) leave();
  }

  async function saveSettings() {
    if (!data || !settings) return;
    setSettingsError(null);
    if (settings.cover.mediaId && !settings.cover.durable) {
      setSettingsError(`${MEDIA_UNAVAILABLE_MESSAGE} Remove it to save your course settings.`);
      return;
    }
    setSaving(true);
    try {
      const { audience, estimatedDurationMinutes, required, language } = data.course;
      const response = await apiFetch(`/api/admin/academy/courses/${courseId}`, {
        method: "PATCH",
        body: JSON.stringify({
          expectedRevision: settings.revision,
          title: settings.title,
          description: settings.description,
          category: settings.category,
          audience,
          estimatedDurationMinutes,
          required,
          language,
          coverMediaId: settings.cover.mediaId || null,
          ...(parseStoredMediaUrl(settings.cover.src) ? { coverObjectPosition: settings.cover.objectPosition } : {}),
        }),
      });
      const body = await response.json();
      if (!response.ok) {
        setSettingsError(body.errors?.[0]?.message || body.error || "Course settings could not be saved.");
        return;
      }
      setData(body);
      setSettings(null);
      await load();
    } catch {
      setSettingsError("Course settings could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function addModule() {
    if (!moduleTitle.trim()) return;
    setError(null);
    let response: Response;
    let body;
    try {
      response = await apiFetch(`/api/admin/academy/courses/${courseId}/modules`, {
        method: "POST",
        body: JSON.stringify({ title: moduleTitle.trim(), summary: "" }),
      });
      body = await response.json();
    } catch {
      setError("The module could not be added. Please try again.");
      return;
    }
    if (!response.ok) {
      setError(body.errors?.[0]?.message || body.error || "The module could not be added.");
      return;
    }
    setModuleTitle("");
    setAddingModule(false);
    await load();
  }

  const coursePreview =
    preview && settings
      ? { ...preview, title: settings.title, description: settings.description, cover: mediaViewFromChoice(settings.cover) }
      : preview;
  const galleryHref = (moduleId: string) => `/academy/templates?courseId=${courseId}&moduleId=${moduleId}`;
  const chosenModule = targetModule || data?.modules.find((module) => openModules[module.id])?.id || data?.modules[0]?.id || "";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="academy-toolbar-row">
        <div className="flex items-center gap-3">
          <button type="button" className="academy-icon-btn" onClick={() => (!anyDirty || confirmDiscard()) && router.push("/academy/courses")} aria-label="Back to courses">
            <ChevronLeft size={16} />
          </button>
          <h1 className="text-xl font-bold">{data?.course.title ?? "Academy Studio"}</h1>
          <span className="academy-draft-pill">{data?.course.versionStatus ?? "draft"}</span>
        </div>
        <div className="academy-actions">
          <a href="/academy/media" target="_blank" rel="noreferrer" className="academy-ghost-btn">
            <Images size={16} /> Media Library
          </a>
          {data?.canEdit ? (
            <AcademyLink href={`/academy/courses/${courseId}/programme/import`} className="academy-ghost-btn" onClick={(event) => anyDirty && !confirmDiscard() && event.preventDefault()}>
              <Upload size={16} /> Import Content
            </AcademyLink>
          ) : null}
          <AcademyLink href={`/academy/courses/${courseId}/programme/review`} className="academy-ghost-btn" onClick={(event) => anyDirty && !confirmDiscard() && event.preventDefault()}>
            <ClipboardCheck size={16} /> Course review
          </AcademyLink>
          <AcademyLink href={`/academy/courses/${courseId}/programme/learn`} className="academy-ghost-btn" onClick={(event) => anyDirty && !confirmDiscard() && event.preventDefault()}>
            <Eye size={16} /> Preview as chauffeur
          </AcademyLink>
        </div>
      </div>
      {error ? <p className="academy-error px-5 py-2" role="alert">{error}</p> : null}
      {preparedKey && data && !(prepared && draftModule) ? <p className="academy-error px-5 py-2" role="alert">This prepared lesson is not available for this course.</p> : null}
      {settings && data ? (
        <section className="academy-course-settings" aria-label="Course settings">
          <h2 className="text-base">Course settings</h2>
          <fieldset disabled={!data.canEdit || saving} className="grid gap-4 md:grid-cols-2">
            <div className="academy-items">
              <Field id="course-title" label="Course title" value={settings.title} onChange={(title) => setSettings({ ...settings, title })} />
              <Field id="course-category" label="Category" value={settings.category} onChange={(category) => setSettings({ ...settings, category })} />
              <Field id="course-description" label="Description" multiline value={settings.description} onChange={(description) => setSettings({ ...settings, description })} />
            </div>
            <div className="academy-items">
              <p className="academy-label">Course cover</p>
              <AcademyMediaField value={settings.cover} disabled={!data.canEdit} onChange={(cover) => setSettings({ ...settings, cover })} />
            </div>
          </fieldset>
          {settingsError ? <p className="academy-error" role="alert">{settingsError}</p> : null}
          <div className="academy-actions justify-end">
            <button type="button" className="academy-outline-btn" onClick={() => (!settingsDirty || confirmDiscard()) && setSettings(null)}>
              {settingsDirty ? "Cancel" : "Close"}
            </button>
            {data.canEdit ? (
              <AcademyButton loading={saving} className={editing ? "academy-outline-btn" : "academy-primary-btn"} disabled={saving || !settingsDirty} onClick={() => saveSettings()}>
                Save course settings
              </AcademyButton>
            ) : null}
          </div>
        </section>
      ) : null}
      <div className="academy-studio-workspace">
        <aside className="academy-curriculum">
          <div className="mb-3 px-1">
            <h2 className="text-base">
              Modules <span className="academy-studio-muted font-medium">{data?.modules.length ?? 0}</span>
            </h2>
          </div>
          <div>
            {(data?.modules ?? []).map((module, index) => (
              <div key={module.id} className="academy-module" data-open={openModules[module.id] ? "true" : "false"}>
                <button
                  type="button"
                  className="academy-module-toggle"
                  aria-expanded={Boolean(openModules[module.id])}
                  onClick={() => {
                    if (!openModules[module.id]) setTargetModule(module.id);
                    setOpenModules((current) => ({ ...current, [module.id]: !current[module.id] }));
                  }}
                >
                  <span className="academy-module-index">{String(index + 1).padStart(2, "0")}</span>
                  <span className="academy-module-title">{cleanTitle(module.title)}</span>
                  <span className="academy-module-count">{module.lessons.length} {module.lessons.length === 1 ? "lesson" : "lessons"}</span>
                  {openModules[module.id] ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>
                {openModules[module.id] ? (
                  <div className="space-y-1 pb-2">
                    {module.lessons.length === 0 && !(creating && draftModuleId === module.id) ? <p className="academy-studio-muted px-3 py-1 text-sm">No lessons yet.</p> : null}
                    {module.lessons.map((lesson) => (
                      <button key={lesson.id} type="button" className="academy-lesson-item" data-selected={!creating && selectedLesson?.id === lesson.id ? "true" : "false"} onClick={() => openLesson(lesson.id)}>
                        {lesson.title}
                        <span className="academy-studio-muted ml-auto text-sm">{TEMPLATE_GALLERY_TITLES[lesson.template]}</span>
                      </button>
                    ))}
                    {creating && draftModuleId === module.id ? (
                      <div className="academy-lesson-item" data-selected="true">
                        {lessonPreview?.draft.title || "New lesson"}
                        <span className="academy-studio-muted ml-auto text-sm">Not saved</span>
                      </div>
                    ) : null}
                    {data?.canEdit ? (
                      <Link href={galleryHref(module.id)} className="block px-3 py-1 text-sm font-semibold text-[#967232]">
                        + Add lesson
                      </Link>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
          {!data?.canEdit ? null : addingModule ? (
            <div className="academy-items mt-3">
              <input className="academy-input" aria-label="New module title" value={moduleTitle} onChange={(event) => setModuleTitle(event.target.value)} placeholder="New module title" onKeyDown={(event) => event.key === "Enter" && addModule()} />
              <div className="academy-actions">
                <AcademyButton className="academy-outline-btn" disabled={!moduleTitle.trim()} onClick={() => addModule()}>Add module</AcademyButton>
                <button type="button" className="academy-ghost-btn" onClick={() => setAddingModule(false)}>Cancel</button>
              </div>
            </div>
          ) : (
            <button type="button" className="academy-ghost-btn mt-4 w-full" onClick={() => setAddingModule(true)}>
              + Add module
            </button>
          )}
        </aside>
        <section className="academy-editor">
          {editing && data ? (
            <>
              <div className="academy-row mb-4">
                <div>
                  <p className="academy-hint">{activeModule ? cleanTitle(activeModule.title) : ""}</p>
                  <h2 className="text-xl">{creating ? "New lesson" : "Edit lesson"}</h2>
                </div>
                {activeTemplate ? <span className="academy-tag">{TEMPLATE_GALLERY_TITLES[activeTemplate]}</span> : null}
              </div>
              {prepared && creating && data.canEdit ? <p className="academy-notice mb-4">This lesson has been prepared for your review. Nothing is saved until you select Save Lesson.</p> : null}
              {savedPrepared ? <p className="academy-notice mb-4">This prepared lesson has already been saved. You are viewing the saved version.</p> : null}
              {creating && draftTemplate ? (
                <LessonEditorForm
                  key={editorKey}
                  draft={{ courseId, moduleId: draftModuleId, template: draftTemplate, prepared: prepared ? { key: preparedKey, initial: preparedLessonDraft(prepared, data) } : undefined }}
                  course={data}
                  onPreview={setLessonPreview}
                  onDirty={setLessonDirty}
                  onCancel={closeEditor}
                  onSaved={(view) => {
                    setData((current) =>
                      current && {
                        ...current,
                        modules: current.modules.map((module) => (module.id === draftModuleId ? { ...module, lessons: [...module.lessons, view.lesson] } : module)),
                      }
                    );
                    setSelectedLessonId(view.lesson.id);
                    leave();
                    load().catch(() => undefined);
                  }}
                />
              ) : selectedLesson ? (
                <LessonEditorForm key={editorKey} lessonId={selectedLesson.id} course={data} onPreview={setLessonPreview} onDirty={setLessonDirty} onCancel={closeEditor} onSaved={() => load().catch(() => undefined)} />
              ) : null}
            </>
          ) : data ? (
            <div className="academy-editor-empty academy-studio-card p-4">
              <div className="academy-editor-empty-photo academy-photo-frame">
                <AcademyCourseCover cover={settings ? mediaViewFromChoice(settings.cover) : data.course.cover} />
              </div>
              <div className="grid gap-3">
                <h3 className="academy-editorial text-[24px] leading-tight">{data.canEdit ? "Add a lesson" : data.course.title}</h3>
                {data.canEdit && chosenModule ? (
                  <>
                    <p className="academy-studio-muted text-sm">
                      Choose a module, then pick a template. You will see the lesson take shape in the preview as you write.
                      {data.course.lessonCount ? " To edit a lesson, select it from the list." : ""}
                    </p>
                    <div className="academy-field">
                      <label className="academy-label" htmlFor="target-module">Module</label>
                      <select id="target-module" className="academy-input" value={chosenModule} onChange={(event) => {
                        setTargetModule(event.target.value);
                        setOpenModules((current) => ({ ...current, [event.target.value]: true }));
                      }}>
                        {data.modules.map((module) => <option key={module.id} value={module.id}>{cleanTitle(module.title)}</option>)}
                      </select>
                    </div>
                    <Link href={galleryHref(chosenModule)} className="academy-gold-btn w-fit">
                      <Plus size={16} /> Add lesson
                    </Link>
                  </>
                ) : (
                  <p className="academy-studio-muted text-sm">{data.canEdit ? "Add a module first, then you can add lessons to it." : "Select a lesson from the list to view it."}</p>
                )}
              </div>
            </div>
          ) : error ? null : (
            <p className="academy-hint">Loading course…</p>
          )}
        </section>
        <aside className="academy-preview-pane" aria-label="Live preview">
          <AcademyLivePreview key={editorKey} course={coursePreview} lesson={lessonPreview} editing={editing} onOpenLesson={openLesson} />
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
