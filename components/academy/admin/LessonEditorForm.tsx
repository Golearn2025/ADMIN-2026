"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ChecklistEditor,
  ConversationEditor,
  ExampleEditor,
  InstructionEditor,
  PolicyEditor,
  QuestionEditor,
  TimelineEditor,
} from "@/components/academy/admin/lesson-editors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api/apiClient";
import type { LessonBuilderView } from "@/lib/academy/contracts";
import type {
  ChecklistItem,
  ConversationTurn,
  DoDontItem,
  InstructionBlock,
  PolicyRule,
  PracticeDefinition,
  TimelineStep,
} from "@/lib/academy/domain";
import { seedContentForTemplate } from "@/lib/academy/content/lesson-seeds";
import { isImplementedLessonTemplate, LESSON_TEMPLATES, type LessonTemplateId } from "@/lib/academy/templates";
import { AcademyPhoto, ACADEMY_PRESENTATION } from "@/components/academy/admin/AcademyMedia";
import { TEMPLATE_GALLERY_TITLES } from "@/components/academy/admin/TemplateCardPreview";

const EMPTY_PRACTICE: PracticeDefinition = {
  id: "practice-1",
  label: "PRACTICE",
  heading: "What would you say?",
  quote: null,
  prompt: "Choose one reply.",
  answers: [
    { id: "answer-a", label: "Approved reply" },
    { id: "answer-b", label: "Reply to review" },
  ],
  correctAnswerId: "answer-a",
  feedbackCorrectTitle: "That is the approved reply",
  feedbackCorrectBody: "This follows the Vantage Lane standard.",
  feedbackReviewTitle: "Please review the professional reply",
  feedbackReviewBody: "Review the approved reply and try the lesson again.",
  approvedReply: "Approved reply",
};

export function LessonEditorForm({
  lessonId,
  draft,
  onSaved,
  onCancel,
  variant = "page",
}: {
  lessonId?: string;
  draft?: {
    courseId: string;
    moduleId: string;
    template: LessonTemplateId;
  };
  onSaved?: (view: LessonBuilderView) => void;
  onCancel?: () => void;
  variant?: "page" | "studio";
}) {
  const [data, setData] = useState<LessonBuilderView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [template, setTemplate] = useState("text");
  const [minutes, setMinutes] = useState(2);
  const [mediaId, setMediaId] = useState("");
  const [statement, setStatement] = useState("");
  const [body, setBody] = useState("");
  const [instructions, setInstructions] = useState<InstructionBlock[]>([]);
  const [doItems, setDoItems] = useState<DoDontItem[]>([]);
  const [dontItems, setDontItems] = useState<DoDontItem[]>([]);
  const [practice, setPractice] = useState<PracticeDefinition>(EMPTY_PRACTICE);
  const [conversationSetting, setConversationSetting] = useState("");
  const [turns, setTurns] = useState<ConversationTurn[]>([]);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [steps, setSteps] = useState<TimelineStep[]>([]);
  const [rules, setRules] = useState<PolicyRule[]>([]);
  const [closing, setClosing] = useState("");

  function hydrate(view: LessonBuilderView) {
    setData(view);
    setTitle(view.lesson.title);
    setTemplate(view.lesson.template);
    setMinutes(view.lesson.minutes);
    setMediaId(view.lesson.mediaId ?? "");
    setStatement(view.lesson.content.statement ?? "");
    setBody(view.lesson.content.body ?? "");
    setInstructions(view.lesson.content.instructions ?? []);
    setDoItems(view.lesson.content.comparison?.doItems ?? []);
    setDontItems(view.lesson.content.comparison?.dontItems ?? []);
    setPractice(view.lesson.content.practice ?? EMPTY_PRACTICE);
    setConversationSetting(view.lesson.content.conversation?.setting ?? "");
    setTurns(view.lesson.content.conversation?.turns ?? []);
    setChecklist(view.lesson.content.checklist?.items ?? []);
    setSteps(view.lesson.content.timeline?.steps ?? []);
    setRules(view.lesson.content.policy?.rules ?? []);
    setClosing(view.lesson.content.policy?.closing ?? "");
  }

  function load() {
    setError(null);
    if (draft) {
      apiFetch(`/api/admin/academy/courses/${draft.courseId}`)
        .then(async (response) => {
          const payload = await response.json();
          if (!response.ok) throw new Error(payload.error || "Unable to load course.");
          const seeded = seedContentForTemplate(draft.template);
          hydrate({
            lesson: {
              id: "draft",
              moduleId: draft.moduleId,
              title: "Untitled lesson",
              template: draft.template,
              minutes: 2,
              sortOrder: 0,
              hasMedia: false,
              hasPractice: Boolean(seeded.practice),
              icon: "shield",
              mediaId: null,
              media: null,
              content: {
                statement: seeded.statement,
                body: seeded.body,
                instructions: seeded.instructions,
                comparison: seeded.comparison,
                practice: seeded.practice,
                conversation: seeded.conversation,
                checklist: seeded.checklist,
                timeline: seeded.timeline,
                policy: seeded.policy,
              },
              courseId: draft.courseId,
              courseTitle: payload.course?.title ?? "Course draft",
              versionStatus: payload.course?.versionStatus ?? "draft",
            },
            templates: LESSON_TEMPLATES.map((item) => ({
              id: item.id,
              number: item.number,
              title: item.title,
              implemented: item.implemented,
            })),
            mediaLibrary: payload.mediaLibrary ?? [],
            canEdit: Boolean(payload.canEdit),
          });
        })
        .catch((err: Error) => setError(err.message));
      return;
    }
    if (!lessonId) {
      setError("Lesson is missing.");
      return;
    }
    apiFetch(`/api/admin/academy/lessons/${lessonId}`)
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Unable to load lesson.");
        hydrate(payload);
      })
      .catch((err: Error) => setError(err.message));
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId, draft?.courseId, draft?.moduleId, draft?.template]);

  function applyTemplate(nextTemplate: string) {
    setTemplate(nextTemplate);
    if (!isImplementedLessonTemplate(nextTemplate)) return;
    const seeded = seedContentForTemplate(nextTemplate);
    if (!statement) setStatement(seeded.statement ?? "");
    if (!body) setBody(seeded.body ?? "");
    if (nextTemplate === "do_dont" && doItems.length === 0) {
      setDoItems(seeded.comparison?.doItems ?? []);
      setDontItems(seeded.comparison?.dontItems ?? []);
    }
    if ((nextTemplate === "interactive_scenario" || nextTemplate === "knowledge_check") && !data?.lesson.content.practice) {
      setPractice(seeded.practice ?? EMPTY_PRACTICE);
    }
    if (nextTemplate === "conversation_simulation" && turns.length === 0) {
      setConversationSetting(seeded.conversation?.setting ?? "");
      setTurns(seeded.conversation?.turns ?? []);
    }
    if (nextTemplate === "interactive_checklist" && checklist.length === 0) {
      setChecklist(seeded.checklist?.items ?? []);
    }
    if (nextTemplate === "process_timeline" && steps.length === 0) {
      setSteps(seeded.timeline?.steps ?? []);
    }
    if (nextTemplate === "rules_policy" && rules.length === 0) {
      setRules(seeded.policy?.rules ?? []);
      setClosing(seeded.policy?.closing ?? "");
    }
  }

  async function save() {
    setSaving(true);
    setError(null);
    setFieldErrors([]);
    const payload = {
      title,
      template,
      minutes,
      mediaId: mediaId || null,
      statement,
      body,
      instructions,
      comparison: template === "do_dont" ? { doItems, dontItems } : null,
      practice: template === "interactive_scenario" || template === "knowledge_check" ? practice : null,
      conversation: template === "conversation_simulation" ? { setting: conversationSetting, turns } : null,
      checklist: template === "interactive_checklist" ? { items: checklist } : null,
      timeline: template === "process_timeline" ? { steps } : null,
      policy: template === "rules_policy" ? { rules, closing: closing || null } : null,
    };
    if (draft) {
      const createdResponse = await apiFetch(`/api/admin/academy/courses/${draft.courseId}/modules/${draft.moduleId}/lessons`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const created = await createdResponse.json();
      if (!createdResponse.ok) {
        setSaving(false);
        setError(created.error || "Unable to save lesson.");
        setFieldErrors((created.errors ?? []).map((item: { message: string }) => item.message));
        return;
      }
      const lessonResponse = await apiFetch(`/api/admin/academy/lessons/${created.lessonId}`);
      const lessonView = await lessonResponse.json();
      setSaving(false);
      if (!lessonResponse.ok) {
        setError(lessonView.error || "Lesson was saved, but the editor could not reload it.");
        return;
      }
      hydrate(lessonView);
      onSaved?.(lessonView);
      return;
    }
    const response = await apiFetch(`/api/admin/academy/lessons/${lessonId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    setSaving(false);
    if (!response.ok) {
      setError(result.error || "Unable to save lesson.");
      setFieldErrors((result.errors ?? []).map((item: { message: string }) => item.message));
      return;
    }
    hydrate(result);
    onSaved?.(result);
  }

  const disabled = !data?.canEdit;
  const locked = data ? !isImplementedLessonTemplate(template) : false;

  return (
    <div className="space-y-4">
      {!data && !error ? <p className="academy-studio-muted text-sm">Loading lesson…</p> : null}
      {error ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm text-destructive">{error}</p>
          <Button variant="outline" onClick={load}>
            Retry
          </Button>
        </div>
      ) : null}
      {fieldErrors.length ? (
        <ul className="list-disc space-y-1 pl-5 text-sm text-destructive">
          {fieldErrors.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : null}
      {data ? (
        <>
          {variant === "page" ? (
            <div className="flex flex-wrap gap-2">
              {draft ? null : (
                <Button variant="outline" asChild>
                  <Link href={`/academy/learn/${data.lesson.courseId}/lessons/${data.lesson.id}`}>Preview lesson</Link>
                </Button>
              )}
              {onCancel ? (
                <button type="button" className="academy-outline-btn" onClick={onCancel}>
                  Cancel
                </button>
              ) : null}
              <button type="button" className="academy-primary-btn" onClick={save} disabled={saving || disabled || locked}>
                Save lesson
              </button>
            </div>
          ) : (
            <div className="flex justify-end gap-2">
              {onCancel ? (
                <button type="button" className="academy-outline-btn" onClick={onCancel}>
                  Cancel
                </button>
              ) : null}
              <button type="button" className="academy-primary-btn academy-primary-btn-compact" onClick={save} disabled={saving || disabled || locked}>
                Save lesson
              </button>
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="lesson-title">Lesson title</Label>
            <Input id="lesson-title" value={title} disabled={disabled} onChange={(event) => setTitle(event.target.value)} />
          </div>
          {variant === "studio" ? (
            <div className="space-y-2">
              <Label>Cover image</Label>
              <div className="academy-cover-frame">
                {data.lesson.media?.src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={data.lesson.media.src} alt={data.lesson.media.alt} />
                ) : (
                  <AcademyPhoto {...ACADEMY_PRESENTATION.foundation} />
                )}
                <span className="academy-cover-replace academy-ghost-btn">Replace</span>
              </div>
              <p className="academy-studio-muted text-sm">
                {data.mediaLibrary.length === 0
                  ? "The Academy media library is empty. Presentation photography is shown until a stored photograph is attached."
                  : "Choose a stored photograph below."}
              </p>
            </div>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="template">Template</Label>
              <select
                id="template"
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={template}
                disabled={disabled}
                onChange={(event) => applyTemplate(event.target.value)}
              >
                {(data.templates ?? []).map((item) => (
                  <option key={item.id} value={item.id} disabled={!item.implemented}>
                    {item.number} {TEMPLATE_GALLERY_TITLES[item.id] ?? item.title}
                    {item.implemented ? "" : " — locked"}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="minutes">Minutes</Label>
              <Input
                id="minutes"
                type="number"
                value={minutes}
                disabled={disabled}
                onChange={(event) => setMinutes(Number(event.target.value))}
              />
            </div>
          </div>
          {locked ? (
            <p className="academy-studio-muted text-sm">This template is locked until assessment and certificate rules are approved.</p>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="media">Optional photograph</Label>
                <select
                  id="media"
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={mediaId}
                  disabled={disabled}
                  onChange={(event) => setMediaId(event.target.value)}
                >
                  <option value="">No photograph</option>
                  {(data.mediaLibrary ?? []).map((media) => (
                    <option key={media.id} value={media.id}>
                      {media.alt}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="statement">Statement</Label>
                <Input id="statement" value={statement} disabled={disabled} onChange={(event) => setStatement(event.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="body">Optional supporting text</Label>
                <Textarea id="body" value={body} disabled={disabled} onChange={(event) => setBody(event.target.value)} />
              </div>
              <InstructionEditor items={instructions} disabled={disabled} onChange={setInstructions} />
              {template === "do_dont" ? (
                <>
                  <ExampleEditor title="Correct examples" addLabel="Add correct example" items={doItems} disabled={disabled} onChange={setDoItems} />
                  <ExampleEditor title="Incorrect examples" addLabel="Add incorrect example" items={dontItems} disabled={disabled} onChange={setDontItems} />
                </>
              ) : null}
              {template === "interactive_scenario" || template === "knowledge_check" ? (
                <QuestionEditor practice={practice} disabled={disabled} onChange={setPractice} />
              ) : null}
              {template === "conversation_simulation" ? (
                <ConversationEditor
                  setting={conversationSetting}
                  turns={turns}
                  disabled={disabled}
                  onChange={(value) => {
                    setConversationSetting(value.setting);
                    setTurns(value.turns);
                  }}
                />
              ) : null}
              {template === "interactive_checklist" ? (
                <ChecklistEditor items={checklist} disabled={disabled} onChange={setChecklist} />
              ) : null}
              {template === "process_timeline" ? <TimelineEditor steps={steps} disabled={disabled} onChange={setSteps} /> : null}
              {template === "rules_policy" ? (
                <PolicyEditor
                  rules={rules}
                  closing={closing}
                  disabled={disabled}
                  onChange={(value) => {
                    setRules(value.rules);
                    setClosing(value.closing ?? "");
                  }}
                />
              ) : null}
            </>
          )}
        </>
      ) : null}
    </div>
  );
}
