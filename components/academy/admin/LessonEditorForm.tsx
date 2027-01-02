"use client";

import { AcademyButton } from "@/components/academy/AcademySpinner";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { apiFetch } from "@/lib/api/apiClient";
import type { CourseBuilderView, LessonBuilderView } from "@/lib/academy/contracts";
import type { LessonContent } from "@/lib/academy/domain";
import {
  blankQuestion,
  contentForTemplate,
  draftHasQuestion,
  draftFromLesson,
  draftToPayload,
  friendlyLessonErrors,
  hasInteraction,
  newLessonDraft,
  validateLessonDraft,
  type LessonDraft,
  type LessonPreviewContext,
} from "@/lib/academy/lesson-draft";
import { temporaryAsset, temporaryMediaView, temporaryPhoto } from "@/lib/academy/programme/photos";
import { AcademyHeroImage } from "@/components/academy/chauffeur/AcademyHeroImage";
import { isImplementedLessonTemplate, isProgrammeTemplate, LESSON_TEMPLATES, type LessonTemplateId } from "@/lib/academy/templates";
import type { FieldError } from "@/lib/academy/validation/shared";
import type { LessonPreviewState } from "./AcademyLivePreview";
import { AcademyMediaField } from "./AcademyMediaField";
import { ChecklistEditor, ConversationEditor, FeedbackEditor, Field, InstructionEditor, newId, QuestionEditor, TextItemEditor } from "./lesson-editors";
import { TEMPLATE_GALLERY_TITLES } from "./TemplateCardPreview";

export function confirmDiscard() {
  return window.confirm("You have unsaved changes. Discard them?");
}

/** Warns before leaving the page with unsaved work, including in-app links. */
export function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const onUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!link || link.getAttribute("target") === "_blank" || event.metaKey || event.ctrlKey) return;
      if (!confirmDiscard()) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);
}

const TEXT_LABELS: Partial<Record<LessonTemplateId, [string, string, string, string]>> = {
  text: ["Key message", "e.g. Punctuality is the foundation of trust.", "Lesson text", "Explain the idea in a few short sentences."],
  image: ["Key message", "e.g. A calm, well-prepared arrival sets the tone.", "Lesson text", "Describe what to notice in the photograph."],
  interactive_scenario: ["The situation", "e.g. Your passenger asks for your personal number.", "More detail", "Add any background the chauffeur needs."],
  rules_policy: ["Why this policy matters", "e.g. Discretion protects our passengers.", "Introduction", "Add any background before the rules."],
};
const DEFAULT_LABELS: [string, string, string, string] = ["Introduction", "e.g. What this lesson covers.", "More detail", "Add any extra explanation."];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="academy-editor-section">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

function contextFromCourse(course: CourseBuilderView, moduleId: string, lessonId: string | null): LessonPreviewContext {
  const lessons = course.modules.flatMap((module) => module.lessons);
  let number = lessons.findIndex((lesson) => lesson.id === lessonId) + 1;
  if (!number) {
    for (const group of course.modules) {
      number += group.lessons.length;
      if (group.id === moduleId) break;
    }
    number += 1;
  }
  return {
    id: lessonId ?? "new-lesson",
    courseId: course.course.id,
    courseTitle: course.course.title,
    moduleTitle: (course.modules.find((module) => module.id === moduleId)?.title ?? "").replace(/^\d+\s/, ""),
    number,
    totalLessons: lessons.length + (lessonId ? 0 : 1),
  };
}

export function LessonEditorForm({
  lessonId,
  draft,
  course,
  onSaved,
  onCancel,
  onPreview,
  onDirty,
}: {
  lessonId?: string;
  draft?: { courseId: string; moduleId: string; template: LessonTemplateId; prepared?: { key: string; initial: LessonDraft } };
  course?: CourseBuilderView;
  onSaved?: (view: LessonBuilderView) => void;
  onCancel?: () => void;
  onPreview?: (state: LessonPreviewState) => void;
  onDirty?: (dirty: boolean) => void;
}) {
  const [state, setState] = useState<LessonDraft | null>(() => (draft ? draft.prepared?.initial ?? newLessonDraft(draft.template) : null));
  const [baseline, setBaseline] = useState(() => (draft ? JSON.stringify(draft.prepared?.initial ?? newLessonDraft(draft.template)) : ""));
  const [savedId, setSavedId] = useState(lessonId ?? null);
  const [view, setView] = useState<LessonBuilderView | null>(null);
  const [loadedCourse, setLoadedCourse] = useState<CourseBuilderView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [serverErrors, setServerErrors] = useState<FieldError[]>([]);
  const [attempted, setAttempted] = useState(false);
  const [titleTouched, setTitleTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [openQuestion, setOpenQuestion] = useState<string | null>(null);
  const summary = useRef<HTMLDivElement>(null);
  const builder = course ?? loadedCourse;
  const draftCourseId = draft?.courseId;
  const needsCourse = !course;

  function hydrate(next: LessonBuilderView) {
    const loaded = draftFromLesson(next);
    setView(next);
    setState(loaded);
    setBaseline(JSON.stringify(loaded));
    setSavedId(next.lesson.id);
    setAttempted(false);
  }

  useEffect(() => {
    let active = true;
    async function read(url: string) {
      const response = await apiFetch(url);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "This lesson could not be loaded.");
      return body;
    }
    setLoadError(null);
    (async () => {
      let courseId = draftCourseId;
      if (lessonId) {
        const body: LessonBuilderView = await read(`/api/admin/academy/lessons/${lessonId}`);
        if (!active) return;
        hydrate(body);
        courseId = body.lesson.courseId;
      }
      if (needsCourse && courseId) {
        const body: CourseBuilderView = await read(`/api/admin/academy/courses/${courseId}`);
        if (active) setLoadedCourse(body);
      }
    })().catch((err: Error) => active && setLoadError(err.message));
    return () => {
      active = false;
    };
  }, [attempt, draftCourseId, lessonId, needsCourse]);

  const dirty = Boolean(state) && JSON.stringify(state) !== baseline;
  useUnsavedWarning(dirty);
  useEffect(() => {
    onDirty?.(dirty);
    return () => onDirty?.(false);
  }, [dirty, onDirty]);

  const moduleId = draft?.moduleId ?? view?.lesson.moduleId ?? "";
  useEffect(() => {
    if (!state || !onPreview) return;
    const context = builder
      ? contextFromCourse(builder, moduleId, savedId)
      : { id: savedId ?? "new-lesson", courseId: view?.lesson.courseId ?? "", courseTitle: view?.lesson.courseTitle ?? "", moduleTitle: "Lesson", number: 1, totalLessons: 1 };
    onPreview({ draft: state, context });
  }, [builder, moduleId, onPreview, savedId, state, view]);

  if (!state) {
    return loadError ? (
      <div className="academy-actions">
        <p className="academy-error" role="alert">{loadError}</p>
        <button type="button" className="academy-outline-btn" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
      </div>
    ) : (
      <p className="academy-hint">Loading lesson…</p>
    );
  }

  const { template, content } = state;
  const canEdit = view ? view.canEdit : Boolean(builder?.canEdit);
  const locked = !isImplementedLessonTemplate(template);
  const errors = attempted ? [...validateLessonDraft(state), ...serverErrors] : [];
  const errorFor = (test: (field: string) => boolean) => errors.find((error) => test(error.field))?.message ?? null;
  const titleError = errorFor((f) => f === "title") ?? (titleTouched && state.title.trim().length < 2 ? "Enter a lesson title of at least 2 characters." : null);
  const needsText = template === "text" || template === "image";
  const [statementLabel, statementHint, bodyLabel, bodyHint] = TEXT_LABELS[template] ?? DEFAULT_LABELS;
  const practice = draftHasQuestion(state) ? content.practice : null;
  const temporary = !state.media.mediaId ? content.meta?.temporaryPhoto : undefined;
  const extraQuestions = template === "knowledge_check" ? content.questions ?? [] : [];
  const setExtra = (id: string, next: (typeof extraQuestions)[number]) => setContent({ questions: extraQuestions.map((q) => (q.id === id ? next : q)) });

  function update(patch: Partial<LessonDraft>) {
    setState((current) => (current ? { ...current, ...patch } : current));
    setServerErrors([]);
    setSaveError(null);
    setJustSaved(false);
  }
  const setContent = (patch: Partial<LessonContent>) => update({ content: { ...content, ...patch } });

  function showSummary() {
    requestAnimationFrame(() => summary.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  }

  async function save() {
    if (!state || saving) return;
    setAttempted(true);
    setSaveError(null);
    setServerErrors([]);
    if (validateLessonDraft(state).length) return showSummary();
    setSaving(true);
    try {
      const body = JSON.stringify(!savedId && draft?.prepared ? { ...draftToPayload(state), preparedKey: draft.prepared.key } : savedId && view?.lesson.revision ? { ...draftToPayload(state), expectedRevision: view.lesson.revision } : draftToPayload(state));
      let response = savedId
        ? await apiFetch(`/api/admin/academy/lessons/${savedId}`, { method: "PATCH", body })
        : await apiFetch(`/api/admin/academy/courses/${draft!.courseId}/modules/${draft!.moduleId}/lessons`, { method: "POST", body });
      let result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const fields = friendlyLessonErrors(result.errors ?? []);
        setServerErrors(fields);
        if (!fields.length) setSaveError(result.error || "The lesson could not be saved. Please try again.");
        showSummary();
        return;
      }
      if (!savedId) {
        // Remember the new id so a failed reload can never create a duplicate.
        setSavedId(result.lessonId);
        setBaseline(JSON.stringify(state));
        response = await apiFetch(`/api/admin/academy/lessons/${result.lessonId}`);
        result = await response.json().catch(() => ({}));
        if (!response.ok) {
          setSaveError("Your lesson was saved, but it could not be reloaded. Please refresh the page.");
          return;
        }
      }
      hydrate(result);
      setJustSaved(true);
      onSaved?.(result);
    } catch {
      setSaveError("The lesson could not be saved. Check your connection and try again.");
      showSummary();
    } finally {
      setSaving(false);
    }
  }

  const groupError = (prefix: string) => {
    const message = errorFor((f) => f.startsWith(prefix));
    return message ? <p className="academy-error">{message}</p> : null;
  };

  return (
    <div className="academy-lesson-editor">
      {loadError ? <p className="academy-error" role="alert">{loadError}</p> : null}
      {(view || builder) && !canEdit ? <p className="academy-notice">This lesson is read-only.</p> : null}
      <fieldset disabled={!canEdit || saving}>
        <Section title="Lesson details">
          <Field id="lesson-title" label="Lesson title" tag="Required" value={state.title} maxLength={120} placeholder="e.g. Arriving on time" error={titleError} onBlur={() => state.title && setTitleTouched(true)} onChange={(title) => update({ title })} />
          <div className="academy-field academy-field-short">
            <label className="academy-label" htmlFor="lesson-minutes">Time to complete (minutes)</label>
            <input id="lesson-minutes" className="academy-input" type="number" min={1} max={180} value={state.minutes || ""} onChange={(event) => update({ minutes: Number(event.target.value) })} />
            {groupError("minutes")}
          </div>
        </Section>
        {locked ? (
          view && isProgrammeTemplate(template) ? (
            <p className="academy-notice">
              This lesson is managed in the course programme.{" "}
              <a className="academy-link" href={`/academy/courses/${view.lesson.courseId}/programme/${template === "final_assessment" ? "assessment" : "certificate"}?source=course`}>Open settings</a>
            </p>
          ) : (
            <p className="academy-notice">This template is not available yet.</p>
          )
        ) : (
          <>
            <Section title="Photography and media">
              {temporary ? (
                <div className="academy-temp-photo">
                  <p className="academy-notice">Temporary image: {temporaryAsset(temporary.asset)?.label}. Add a permanent photograph below to replace it.</p>
                  <div className="academy-c"><AcademyHeroImage media={temporaryMediaView(temporary)} /></div>
                  <Field id="lesson-photo-suggestion" label="Suggested replacement" multiline value={content.meta?.photoSuggestion ?? ""} onChange={(photoSuggestion) => setContent({ meta: { ...content.meta, photoSuggestion } })} />
                </div>
              ) : null}
              <AcademyMediaField value={state.media} disabled={!canEdit} required={template === "image" && !temporary} error={errorFor((f) => f === "mediaId")} onChange={(media) => update({ media })} />
            </Section>
            <Section title="Lesson content">
              {needsText ? <p className="academy-hint">Fill in at least one of these two fields.</p> : null}
              <Field id="lesson-statement" label={statementLabel} tag={needsText ? undefined : "Optional"} value={content.statement ?? ""} placeholder={statementHint} onChange={(statement) => setContent({ statement })} />
              <Field id="lesson-body" label={bodyLabel} tag={needsText ? undefined : "Optional"} multiline value={content.body ?? ""} placeholder={bodyHint} error={errorFor((f) => f === "body")} onChange={(body) => setContent({ body })} />
              {needsText || content.instructions.length ? (
                <>
                  <InstructionEditor items={content.instructions} onChange={(instructions) => setContent({ instructions })} />
                  {groupError("instructions")}
                </>
              ) : null}
              {template === "do_dont" && content.comparison ? (
                <>
                  <TextItemEditor title="Do" noun="Do example" tone="good" bodyOptional items={content.comparison.doItems} placeholders={["e.g. Greet the passenger by name", "e.g. Confirm their name quietly."]} onChange={(doItems) => setContent({ comparison: { ...content.comparison!, doItems } })} />
                  <TextItemEditor title="Don't" noun="Don't example" tone="review" bodyOptional items={content.comparison.dontItems} placeholders={["e.g. Discuss other passengers", "e.g. Never mention who else you drive."]} onChange={(dontItems) => setContent({ comparison: { ...content.comparison!, dontItems } })} />
                  {groupError("comparison")}
                </>
              ) : null}
              {practice ? (
                <>
                  {view?.lesson.bankLinked && template === "knowledge_check" ? <p className="academy-hint">These questions are shared with the course question bank. Saving changes them there too.</p> : null}
                  <QuestionEditor practice={practice} scenario={template === "interactive_scenario"} error={errorFor((f) => f === "practice.prompt")} onChange={(next) => setContent({ practice: next })} />
                  {errorFor((f) => f.startsWith("practice") && f !== "practice.prompt") ? <p className="academy-error">{errorFor((f) => f.startsWith("practice") && f !== "practice.prompt")}</p> : null}
                </>
              ) : null}
              {template === "conversation_simulation" && content.conversation ? (
                <>
                  <ConversationEditor {...content.conversation} onChange={(conversation) => setContent({ conversation })} />
                  {groupError("conversation")}
                  <button type="button" className="academy-outline-btn w-fit" onClick={() => {
                    if (!practice) setContent({ practice: blankQuestion(template, newId("reply")) });
                    else if (window.confirm("Remove the choice of replies?")) setContent({ practice: null });
                  }}>
                    {practice ? "Remove reply choices" : "Add reply choices"}
                  </button>
                </>
              ) : null}
              {template === "interactive_checklist" ? <p className="academy-hint">Add the items to tick in the next section.</p> : null}
              {template === "process_timeline" && content.timeline ? (
                <>
                  <TextItemEditor title="Steps" noun="Step" min={2} max={10} bodyLabel="What happens" items={content.timeline.steps} placeholders={["e.g. Check the flight", "e.g. Confirm the landing time before you set off."]} onChange={(steps) => setContent({ timeline: { steps } })} />
                  {groupError("timeline")}
                </>
              ) : null}
              {template === "rules_policy" && content.policy ? (
                <>
                  <TextItemEditor title="Rules" noun="Rule" max={12} bodyLabel="Explanation" items={content.policy.rules} placeholders={["e.g. No photographs of passengers", "e.g. Never photograph passengers or their belongings."]} onChange={(rules) => setContent({ policy: { ...content.policy!, rules } })} />
                  <Field id="policy-closing" label="Closing note" tag="Optional" multiline value={content.policy.closing ?? ""} placeholder="e.g. If in doubt, contact the operations team." onChange={(closing) => setContent({ policy: { ...content.policy!, closing: closing || null } })} />
                  {groupError("policy")}
                </>
              ) : null}
            </Section>
            {hasInteraction(template) || practice ? (
              <Section title="Interaction and feedback">
                {practice ? <FeedbackEditor practice={practice} onChange={(next) => setContent({ practice: next })} /> : null}
                {template === "knowledge_check" ? (
                  <>
                    {extraQuestions.map((q, i) => (
                      <details key={q.id} className="academy-item" open={q.id === openQuestion || undefined} onToggle={(e) => { const o = e.currentTarget.open; setOpenQuestion((cur) => (o ? q.id : cur === q.id ? null : cur)); }}>
                        <summary>Question {i + 2}: {q.prompt || "New question"}</summary>
                        <QuestionEditor prefix={`${q.id}-`} practice={q} scenario={false} onChange={(next) => setExtra(q.id, next)} />
                        <FeedbackEditor prefix={`${q.id}-`} practice={q} onChange={(next) => setExtra(q.id, next)} />
                        <button type="button" className="academy-ghost-btn w-fit" onClick={() => window.confirm(`Remove question ${i + 2}?`) && setContent({ questions: extraQuestions.filter((x) => x.id !== q.id) })}>Remove question</button>
                      </details>
                    ))}
                    {extraQuestions.length < 19 ? <button type="button" className="academy-outline-btn w-fit" onClick={() => { const id = newId("q"); setOpenQuestion(id); setContent({ questions: [...extraQuestions, blankQuestion(template, id)] }); }}>Add another question</button> : null}
                  </>
                ) : null}
                {template === "interactive_checklist" && content.checklist ? (
                  <>
                    <ChecklistEditor items={content.checklist.items} onChange={(items) => setContent({ checklist: { items } })} />
                    {groupError("checklist")}
                  </>
                ) : null}
              </Section>
            ) : null}
            <details className="academy-editor-section academy-advanced">
              <summary>Advanced settings</summary>
              <div className="academy-field">
                <label className="academy-label" htmlFor="lesson-template">Lesson template</label>
                <select id="lesson-template" className="academy-input" value={template} onChange={(event) => {
                  const next = event.target.value as LessonTemplateId;
                  update({ template: next, content: contentForTemplate(next, content) });
                }}>
                  {LESSON_TEMPLATES.filter((item) => item.implemented).map((item) => (
                    <option key={item.id} value={item.id}>{TEMPLATE_GALLERY_TITLES[item.id]}</option>
                  ))}
                </select>
                <p className="academy-hint">Changing the template keeps your title, photograph and main text.</p>
              </div>
              <Field id="lesson-objective" label="Learning objective" tag="Optional" value={content.objective ?? ""} onChange={(objective) => setContent({ objective })} />
              {practice ? (
                <>
                  <Field id="practice-heading" label="Heading above the question" value={practice.heading} onChange={(heading) => setContent({ practice: { ...practice, heading } })} />
                  <Field id="practice-approved" label="Model answer shown with feedback" tag="Optional" hint="Leave blank to show the correct answer." value={practice.approvedReply ?? ""} onChange={(value) => setContent({ practice: { ...practice, approvedReply: value || null } })} />
                  {template === "knowledge_check" && practice.quote ? (
                    <Field id="practice-quote" label="Quote" tag="Optional" value={practice.quote} onChange={(value) => setContent({ practice: { ...practice, quote: value || null } })} />
                  ) : null}
                </>
              ) : null}
            </details>
          </>
        )}
      </fieldset>
      <div ref={summary}>
        {errors.length || saveError ? (
          <div className="academy-error-summary" role="alert">
            <strong>{saveError ?? "Please check the following before saving:"}</strong>
            {errors.length ? <ul>{errors.map((error) => <li key={error.message}>{error.message}</li>)}</ul> : null}
          </div>
        ) : null}
      </div>
      <div className="academy-save-bar">
        <span className="academy-hint" role="status">
          {justSaved ? "Lesson saved." : dirty ? "Unsaved changes" : savedId ? "All changes saved" : "Not saved yet"}
        </span>
        <div className="academy-actions">
          {onCancel ? (
            <button type="button" className="academy-outline-btn" disabled={saving} onClick={() => (!dirty || confirmDiscard()) && onCancel()}>
              {savedId && !dirty ? "Close" : "Cancel"}
            </button>
          ) : null}
          {canEdit && !locked ? (
            <AcademyButton loading={saving} className="academy-primary-btn" disabled={saving} onClick={() => save()}>
              Save Lesson
            </AcademyButton>
          ) : null}
        </div>
      </div>
    </div>
  );
}
