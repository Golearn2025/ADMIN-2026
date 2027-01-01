/**
 * One source of truth for questions. In storage, a knowledge check in a course version that
 * has a final assessment keeps only `questionRefs`. The questions themselves live in the bank
 * of that same version. In memory they are expanded so every reader works unchanged.
 */
import type { AcademyStoreSnapshot, LessonContent, LessonRecord, PracticeDefinition } from "../domain";
import { AcademyServiceError } from "../services/helpers";
import type { FieldError } from "../validation/shared";
import type { AssessmentProgramme, BankQuestion } from "./types";
import { CONTENT_ID, parseQuestion } from "./validate";

type Display = NonNullable<BankQuestion["display"]>;

const defaults = (explanation: string): Required<Display> => ({
  label: "KNOWLEDGE CHECK",
  heading: "Knowledge check",
  quote: null,
  feedbackCorrectTitle: "Correct",
  feedbackReviewTitle: "Not quite",
  feedbackReviewBody: `Look again at the lesson. ${explanation}`,
  approvedReply: null,
});

export function toPractice(q: BankQuestion): PracticeDefinition {
  return {
    id: q.id,
    ...defaults(q.explanation),
    ...q.display,
    prompt: q.text,
    answers: q.options.map((o) => ({ ...o })),
    correctAnswerId: q.correctOptionId,
    feedbackCorrectBody: q.explanation,
  };
}

export const checkQuestions = (c: LessonContent): PracticeDefinition[] => [...(c.practice ? [c.practice] : []), ...(c.questions ?? [])];

function withQuestions(c: LessonContent, list: PracticeDefinition[]): LessonContent {
  const { questions: _q, questionRefs: _r, ...rest } = c;
  void _q; void _r;
  return { ...rest, practice: list[0] ?? null, ...(list.length > 1 ? { questions: list.slice(1) } : {}) };
}

export const bankLesson = (lessons: LessonRecord[], versionId: string) =>
  lessons.find((l) => l.courseVersionId === versionId && l.template === "final_assessment" && l.content.assessment);

/** The bank of one exact course version. Official exams must read through this. */
export function assessmentForVersion(snapshot: AcademyStoreSnapshot, versionId: string, opts: { published?: boolean } = {}): AssessmentProgramme | null {
  const version = snapshot.versions.find((v) => v.id === versionId);
  if (!version || (opts.published && !version.publishedAt)) return null;
  return bankLesson(snapshot.lessons, versionId)?.content.assessment ?? null;
}

function banks(lessons: LessonRecord[]) {
  const map = new Map<string, Map<string, BankQuestion>>();
  for (const l of lessons) {
    if (l.template === "final_assessment" && l.content.assessment) map.set(l.courseVersionId, new Map(l.content.assessment.questions.map((q) => [q.id, q])));
  }
  return map;
}

export function expandQuestions(lessons: LessonRecord[]): LessonRecord[] {
  const all = banks(lessons);
  return lessons.map((l) => {
    const refs = l.content.questionRefs;
    if (!refs) return l;
    const bank = all.get(l.courseVersionId);
    const list = refs.map((id) => {
      const q = bank?.get(id);
      if (!q) throw new Error(`Question ${id} is missing from the question bank of this course version.`);
      return toPractice(q);
    });
    return { ...l, content: withQuestions(l.content, list) };
  });
}

export function storedContent(l: LessonRecord, bank: Map<string, BankQuestion> | undefined): LessonContent {
  const list = checkQuestions(l.content);
  if (!bank || l.template !== "knowledge_check" || !list.length) return l.content;
  for (const p of list) if (!bank.get(p.id)?.practice) throw new Error(`Question ${p.id} is not a practice question in the question bank.`);
  const { questions: _q, ...rest } = l.content;
  void _q;
  return { ...rest, practice: null, questionRefs: list.map((p) => p.id) };
}

export function collapseQuestions(lessons: LessonRecord[]): LessonRecord[] {
  const all = banks(lessons);
  return lessons.map((l) => {
    const content = storedContent(l, all.get(l.courseVersionId));
    return content === l.content ? l : { ...l, content };
  });
}

export function bankIndex(lessons: LessonRecord[]) {
  return banks(lessons);
}

const stable = (v: unknown): string =>
  Array.isArray(v) ? `[${v.map(stable).join(",")}]`
    : v && typeof v === "object" ? `{${Object.keys(v).filter((k) => (v as Record<string, unknown>)[k] !== undefined).sort().map((k) => `${k}:${stable((v as Record<string, unknown>)[k])}`).join(",")}}`
      : JSON.stringify(v ?? null);

export const sameQuestion = (a: BankQuestion, b: BankQuestion) => stable({ ...a, status: 0, version: 0 }) === stable({ ...b, status: 0, version: 0 });

/** Applies the editable fields of a knowledge check question to its bank entry. */
export function fromPractice(p: PracticeDefinition, base: BankQuestion): BankQuestion {
  const base0 = defaults(p.feedbackCorrectBody);
  const display: Display = {};
  const correct = p.answers.find((a) => a.id === p.correctAnswerId)?.label;
  for (const key of Object.keys(base0) as Array<keyof Display>) {
    const value = p[key];
    if (!value || value === base0[key] || (key === "approvedReply" && value === correct)) continue;
    display[key] = value;
  }
  const { display: _d, ...rest } = base;
  void _d;
  return {
    ...rest, text: p.prompt, options: p.answers.map((a) => ({ ...a })), correctOptionId: p.correctAnswerId,
    explanation: p.feedbackCorrectBody, practice: true, ...(Object.keys(display).length ? { display } : {}),
  };
}

export const usesQuestion = (lessons: LessonRecord[], versionId: string, id: string) =>
  lessons.filter((l) => l.courseVersionId === versionId && l.template === "knowledge_check" && checkQuestions(l.content).some((p) => p.id === id));

/**
 * Reconciles the knowledge checks of a draft with its bank after a change.
 * `source` says which side wins when they differ: "bank" for imports and bank edits,
 * "lesson" for an edit made in Studio to `editedId`.
 */
export function syncBank(snapshot: AcademyStoreSnapshot, versionId: string, opts: { editedId?: string; now: string }) {
  const owner = bankLesson(snapshot.lessons, versionId);
  if (!owner) return;
  const assessment = owner.content.assessment!;
  const before = stable(assessment.questions);
  const bank = new Map(assessment.questions.map((q) => [q.id, q]));
  const checks = snapshot.lessons.filter((l) => l.courseVersionId === versionId && l.template === "knowledge_check");
  // The edited lesson goes first so that it keeps its IDs.
  checks.sort((a, b) => Number(a.id === opts.editedId) - Number(b.id === opts.editedId));
  const taken = new Set<string>();

  for (const lesson of checks) {
    const edited = lesson.id === opts.editedId;
    const mod = snapshot.modules.find((m) => m.id === lesson.moduleId);
    const siblings = new Set(snapshot.lessons.filter((l) => l.moduleId === lesson.moduleId).map((l) => l.content.meta?.contentId ?? `lesson-${l.id}`));
    const moduleTitle = (mod?.title ?? "Course").replace(/^\d+\s/, "") || "Course";
    const peer = [...bank.values()].find((q) => siblings.has(q.lessonContentId) || q.moduleTitle === moduleTitle);
    const used = new Set<string>();
    const list = checkQuestions(lesson.content).map((p, i) => {
      let id = p.id;
      let q = bank.get(id);
      // Generic IDs such as "practice-1" and copies must not take over another lesson's question.
      const generic = /^practice-\d+$/.test(id);
      if (!CONTENT_ID.test(id) || taken.has(id) || (generic && (q ? q.lessonContentId !== (lesson.content.meta?.contentId ?? `lesson-${lesson.id}`) : true))) {
        id = `${lesson.id}-q${i + 1}`;
        for (let n = 2; taken.has(id) || (bank.has(id) && bank.get(id)!.lessonContentId !== (lesson.content.meta?.contentId ?? `lesson-${lesson.id}`)); n++) id = `${lesson.id}-q${i + 1}-${n}`;
        q = bank.get(id);
      }
      taken.add(id);
      let next: BankQuestion;
      if (!q) {
        const errors: FieldError[] = [];
        next = parseQuestion(fromPractice(p, {
          id, moduleKey: peer?.moduleKey ?? lesson.moduleId, moduleTitle: peer?.moduleTitle ?? moduleTitle,
          lessonContentId: lesson.content.meta?.contentId ?? `lesson-${lesson.id}`, lessonTitle: lesson.title,
          text: "", options: [], correctOptionId: "", explanation: "", difficulty: "medium", critical: false, status: "draft", version: 1, practice: true,
        }), errors);
        if (errors.length) throw new AcademyServiceError(errors[0].message, 400, [{ field: "questions", message: errors[0].message }]);
      } else if (edited) {
        const errors: FieldError[] = [];
        const merged = fromPractice(p, q);
        const old = toPractice(q);
        // An untouched default review message keeps following the explanation.
        if (!q.display?.feedbackReviewBody && merged.display?.feedbackReviewBody === old.feedbackReviewBody) {
          delete merged.display.feedbackReviewBody;
          if (!Object.keys(merged.display).length) delete merged.display;
        }
        next = parseQuestion(merged, errors);
        if (errors.length) throw new AcademyServiceError(errors[0].message, 400, [{ field: "questions", message: errors[0].message }]);
        if (!sameQuestion(q, next)) next = { ...next, version: q.version + 1, status: "draft" };
        else next = q;
      } else next = q.practice ? q : { ...q, practice: true, version: q.version + 1 };
      if (next.options.some((o) => used.has(o.id))) next = { ...next, ...renameOptions(next) };
      next.options.forEach((o) => used.add(o.id));
      bank.set(id, next);
      return toPractice(next);
    });
    const content = withQuestions(lesson.content, list);
    if (stable(checkQuestions(lesson.content)) !== stable(list)) {
      lesson.content = content;
      lesson.updatedAt = opts.now;
    }
  }
  if (bank.size > 1000) throw new AcademyServiceError("The question bank is full.", 400);
  const questions = [...bank.values()];
  if (stable(questions) !== before) {
    owner.content = { ...owner.content, assessment: { ...assessment, questions } };
    owner.updatedAt = opts.now;
  }
}

function renameOptions(q: BankQuestion) {
  return { options: q.options.map((o, i) => ({ ...o, id: `${q.id}-${i + 1}` })), correctOptionId: `${q.id}-${q.options.findIndex((o) => o.id === q.correctOptionId) + 1}` };
}

/** Removes a question from the knowledge checks that use it. */
export function detachQuestion(snapshot: AcademyStoreSnapshot, versionId: string, id: string, now: string) {
  for (const lesson of usesQuestion(snapshot.lessons, versionId, id)) {
    const rest = checkQuestions(lesson.content).filter((p) => p.id !== id);
    if (!rest.length) throw new AcademyServiceError(`"${lesson.title}" needs at least one question. Add another question to it in Studio first.`, 409);
    lesson.content = withQuestions(lesson.content, rest);
    lesson.updatedAt = now;
  }
}

/** Expands knowledge checks with the given bank, keeping unknown questions as they are. */
export function resolveQuestions(content: LessonContent, bank: Map<string, BankQuestion>): LessonContent {
  const list = checkQuestions(content);
  return list.length ? withQuestions(content, list.map((p) => (bank.has(p.id) ? toPractice(bank.get(p.id)!) : p))) : content;
}
