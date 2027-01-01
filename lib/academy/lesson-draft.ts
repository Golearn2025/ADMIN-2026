/**
 * Unsaved lesson editor state. Pure functions shared by the editor and the live preview.
 * Nothing here performs I/O.
 */
import { evaluateLessonAnswer, evaluatePractice, playerExtras, toPlayerPractice } from "./assessment";
import { lessonMedia } from "./programme/photos";
import type { LessonBuilderView, LessonWriteInput, MediaView, PlayerLessonView, PracticeFeedbackView } from "./contracts";
import type { LessonContent, PracticeDefinition } from "./domain";
import { DEFAULT_OBJECT_POSITION, parseStoredMediaUrl } from "./media-library/framing";
import type { LessonTemplateId } from "./templates";
import { emptyLessonContent, normaliseLessonContent, validateLessonWrite } from "./validation/lesson";
import type { FieldError } from "./validation/shared";

export type LessonMediaChoice = {
  mediaId: string;
  src: string | null;
  alt: string;
  objectPosition: string;
  /** False when the photograph can be previewed but not saved to this course. */
  durable: boolean;
};

export const NO_MEDIA: LessonMediaChoice = {
  mediaId: "",
  src: null,
  alt: "",
  objectPosition: DEFAULT_OBJECT_POSITION,
  durable: true,
};

export type LessonDraft = {
  title: string;
  template: LessonTemplateId;
  minutes: number;
  media: LessonMediaChoice;
  content: LessonContent;
};

export type LessonPreviewContext = {
  id: string;
  courseId: string;
  courseTitle: string;
  moduleTitle: string;
  number: number;
  totalLessons: number;
};

export type LessonFeedbackMode = "interactive" | "correct" | "review";

export const MEDIA_UNAVAILABLE_MESSAGE =
  "This photograph is for preview only. Saving photographs to courses will be available soon.";

export function hasQuestion(template: LessonTemplateId) {
  return template === "interactive_scenario" || template === "knowledge_check";
}

export function hasInteraction(template: LessonTemplateId) {
  return hasQuestion(template) || template === "interactive_checklist";
}

/** Conversations may optionally end with a choice of replies. */
export function draftHasQuestion(draft: Pick<LessonDraft, "template" | "content">) {
  return hasQuestion(draft.template) || (draft.template === "conversation_simulation" && Boolean(draft.content.practice));
}

export function blankQuestion(template: LessonTemplateId, id: string): PracticeDefinition {
  const base = blankPractice(template);
  return { ...base, id, heading: template === "conversation_simulation" ? "How would you reply?" : base.heading, answers: base.answers.map((a, i) => ({ ...a, id: `${id}-${i + 1}` })), correctAnswerId: `${id}-1` };
}

function blankPractice(template: LessonTemplateId): PracticeDefinition {
  const check = template === "knowledge_check";
  return {
    id: "practice-1",
    label: check ? "KNOWLEDGE CHECK" : "PRACTICE",
    heading: check ? "Knowledge check" : "What would you do?",
    quote: null,
    prompt: "",
    answers: [
      { id: "answer-a", label: "" },
      { id: "answer-b", label: "" },
    ],
    correctAnswerId: "answer-a",
    feedbackCorrectTitle: "That's right",
    feedbackCorrectBody: "This follows the Vantage Lane standard.",
    feedbackReviewTitle: "Not quite",
    feedbackReviewBody: "Have another look and try again.",
    approvedReply: null,
  };
}

/** Fills only the structure a template needs, leaving the author's text empty. */
export function contentForTemplate(template: LessonTemplateId, base: LessonContent = emptyLessonContent()): LessonContent {
  const content = { ...base };
  if (template === "do_dont" && !content.comparison) {
    content.comparison = {
      doItems: [{ id: "do-1", title: "", body: "" }],
      dontItems: [{ id: "dont-1", title: "", body: "" }],
    };
  }
  if (hasQuestion(template) && !content.practice) content.practice = blankPractice(template);
  if (template === "conversation_simulation" && !content.conversation) {
    content.conversation = {
      setting: "",
      turns: [
        { id: "turn-1", speaker: "Passenger", text: "" },
        { id: "turn-2", speaker: "Chauffeur", text: "" },
      ],
    };
  }
  if (template === "interactive_checklist" && !content.checklist) {
    content.checklist = {
      items: [
        { id: "check-1", title: "", body: "", required: true },
        { id: "check-2", title: "", body: "", required: true },
      ],
    };
  }
  if (template === "process_timeline" && !content.timeline) {
    content.timeline = {
      steps: [
        { id: "step-1", title: "", body: "" },
        { id: "step-2", title: "", body: "" },
      ],
    };
  }
  if (template === "rules_policy" && !content.policy) {
    content.policy = { rules: [{ id: "rule-1", title: "", body: "" }], closing: null };
  }
  return content;
}

export function newLessonDraft(template: LessonTemplateId): LessonDraft {
  return { title: "", template, minutes: 2, media: NO_MEDIA, content: contentForTemplate(template) };
}

export function mediaChoiceFromView(mediaId: string | null, media: MediaView | null): LessonMediaChoice {
  if (!mediaId) return NO_MEDIA;
  return {
    mediaId,
    src: media?.src ?? null,
    alt: media?.alt ?? "",
    objectPosition: media?.objectPosition ?? DEFAULT_OBJECT_POSITION,
    durable: true,
  };
}

export function draftFromLesson(view: LessonBuilderView): LessonDraft {
  const { lesson } = view;
  return {
    title: lesson.title,
    template: lesson.template,
    minutes: lesson.minutes,
    media: mediaChoiceFromView(lesson.mediaId, lesson.media),
    content: contentForTemplate(lesson.template, withoutDerivedReply(normaliseLessonContent(lesson.content))),
  };
}

function withoutDerivedReply(content: LessonContent): LessonContent {
  const practice = content.practice;
  const correct = practice?.answers.find((answer) => answer.id === practice.correctAnswerId);
  const strip = (p: PracticeDefinition) => (p.approvedReply && p.approvedReply === p.answers.find((a) => a.id === p.correctAnswerId)?.label ? { ...p, approvedReply: null } : p);
  const next = content.questions ? { ...content, questions: content.questions.map(strip) } : content;
  if (!practice || !correct || practice.approvedReply !== correct.label) return next;
  return { ...next, practice: { ...practice, approvedReply: null } };
}

export function mediaViewFromChoice(choice: LessonMediaChoice): MediaView | null {
  if (!choice.mediaId) return null;
  return {
    id: choice.mediaId,
    alt: choice.alt || "Photograph",
    src: choice.src,
    webpSrc: null,
    missing: !choice.src,
    objectPosition: choice.objectPosition,
  };
}

function relevantContent(draft: LessonDraft): LessonContent {
  const { template, content } = draft;
  const withReply = (p: PracticeDefinition): PracticeDefinition => {
    const correct = p.answers.find((answer) => answer.id === p.correctAnswerId);
    return { ...p, approvedReply: p.approvedReply?.trim() || correct?.label.trim() || null };
  };
  const practice = draftHasQuestion(draft) && content.practice ? withReply(content.practice) : null;
  const questions = template === "knowledge_check" ? (content.questions ?? []).map(withReply) : [];
  return {
    ...(content.questions ? { questions } : {}),
    ...(content.objective !== undefined ? { objective: content.objective.trim() } : {}),
    ...(content.meta ? { meta: content.meta } : {}),
    statement: content.statement?.trim() || null,
    body: content.body?.trim() || null,
    instructions: content.instructions,
    comparison: template === "do_dont" ? content.comparison : null,
    practice,
    conversation: template === "conversation_simulation" ? content.conversation : null,
    checklist: template === "interactive_checklist" ? content.checklist : null,
    timeline: template === "process_timeline" ? content.timeline : null,
    policy: template === "rules_policy" ? content.policy : null,
  };
}

export function draftToPayload(draft: LessonDraft): LessonWriteInput {
  const { meta, ...content } = relevantContent(draft);
  return {
    ...(meta?.photoSuggestion !== undefined ? { photoSuggestion: meta.photoSuggestion } : {}),
    title: draft.title.trim(),
    template: draft.template,
    minutes: draft.minutes,
    mediaId: draft.media.mediaId || null,
    ...(parseStoredMediaUrl(draft.media.src) ? { mediaObjectPosition: draft.media.objectPosition } : {}),
    ...content,
    // Empty strings stop the server from substituting sample text.
    statement: content.statement ?? "",
    body: content.body ?? "",
  };
}

const FRIENDLY: Array<[RegExp, string]> = [
  [/^title$/, "Enter a lesson title of at least 2 characters."],
  [/^minutes$/, "Enter a duration of at least 1 minute."],
  [/^body$/, "Add a key message or some lesson text."],
  [/^mediaId$/, "Add a photograph to this lesson."],
  [/^instructions/, "Give each key point a heading and some text."],
  [/^comparison/, "Add at least one Do example and one Don't example, each with a heading."],
  [/^practice\.prompt$/, "Enter the question."],
  [/^practice\.answers$/, "Fill in at least two answers."],
  [/^practice\.correctAnswerId$/, "Mark one answer as correct."],
  [/^conversation/, "Add at least two lines of dialogue, each with a speaker and what they say."],
  [/^checklist/, "Add at least two checklist items, each with a heading."],
  [/^timeline/, "Add at least two steps, each with a heading and a description."],
  [/^policy/, "Add at least one rule, with a heading and an explanation."],
];

export function friendlyLessonErrors(errors: FieldError[]): FieldError[] {
  const seen = new Set<string>();
  const result: FieldError[] = [];
  for (const error of errors) {
    const message = FRIENDLY.find(([pattern]) => pattern.test(error.field))?.[1] ?? error.message;
    if (seen.has(message)) continue;
    seen.add(message);
    result.push({ field: error.field, message });
  }
  return result;
}

export function validateLessonDraft(draft: LessonDraft): FieldError[] {
  const validated = validateLessonWrite(draftToPayload(draft), undefined, { meta: draft.content.meta });
  const errors = validated.ok ? [] : friendlyLessonErrors(validated.errors);
  if (draft.media.mediaId && !draft.media.durable) {
    errors.push({
      field: "mediaId",
      message: `${MEDIA_UNAVAILABLE_MESSAGE} ${draft.template === "image" ? "Choose another template in Advanced settings to save this lesson now." : "Remove it to save this lesson."}`,
    });
  }
  return errors;
}

export function draftFeedback(draft: LessonDraft, answerId: string): PracticeFeedbackView {
  return evaluateLessonAnswer(relevantContent(draft), answerId);
}

export function draftFeedbackForMode(draft: LessonDraft, mode: LessonFeedbackMode): PracticeFeedbackView | null {
  const practice = relevantContent(draft).practice;
  if (!practice || mode === "interactive") return null;
  const answer = practice.answers.find((item) => (item.id === practice.correctAnswerId) === (mode === "correct"));
  return answer ? evaluatePractice(practice, answer.id) : null;
}

const or = (value: string, fallback: string) => (value.trim() ? value : fallback);

/** Builds the learner view from unsaved state. Placeholders exist only in the preview. */
export function draftToPlayerLesson(draft: LessonDraft, context: LessonPreviewContext): PlayerLessonView {
  const content = relevantContent(draft);
  const items = <T extends { title: string }>(rows: T[], noun: string) =>
    rows.map((row, index) => ({ ...row, title: or(row.title, `${noun} ${index + 1}`) }));
  const practice = toPlayerPractice(content.practice);
  return {
    ...context,
    title: or(draft.title, "Your lesson title"),
    template: draft.template,
    minutes: draft.minutes,
    icon: "shield",
    statement: content.statement,
    body: content.body,
    instructions: items(content.instructions, "Key point"),
    comparison: content.comparison
      ? { doItems: items(content.comparison.doItems, "Example"), dontItems: items(content.comparison.dontItems, "Example") }
      : null,
    conversation: content.conversation
      ? {
          setting: content.conversation.setting,
          turns: content.conversation.turns.map((turn) => ({
            ...turn,
            speaker: or(turn.speaker, "Speaker"),
            text: or(turn.text, "What they say…"),
          })),
        }
      : null,
    checklist: content.checklist ? { items: items(content.checklist.items, "Item") } : null,
    timeline: content.timeline ? { steps: items(content.timeline.steps, "Step") } : null,
    policy: content.policy ? { rules: items(content.policy.rules, "Rule"), closing: content.policy.closing } : null,
    media: lessonMedia(mediaViewFromChoice(draft.media), content),
    ...playerExtras(content),
    practice: practice
      ? {
          ...practice,
          prompt: or(practice.prompt, "Your question will appear here."),
          answers: practice.answers.map((answer, index) => ({ ...answer, label: or(answer.label, `Answer ${index + 1}`) })),
        }
      : null,
    progress: { completed: 0, total: context.totalLessons, percent: 0, label: "Preview" },
  };
}
