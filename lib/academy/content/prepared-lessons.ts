/**
 * Owner-supplied lessons prepared for review. Opening one only fills an unsaved editor;
 * nothing is stored until an administrator selects Save Lesson.
 */
import type { CourseBuilderView } from "../contracts";
import { mediaChoiceFromView, newLessonDraft, type LessonDraft } from "../lesson-draft";
import type { LessonTemplateId } from "../templates";

export type PreparedLesson = {
  courseId: string;
  moduleId: string;
  title: string;
  template: LessonTemplateId;
  minutes: number;
  mediaId: string;
  statement: string;
  paragraphs: string[];
};

export const PREPARED_LESSONS: Record<string, PreparedLesson> = {
  "foundation-1-1": {
    courseId: "5f0136bf-330b-47a9-9a83-207943bdb9a9",
    moduleId: "7cb99693-41c7-43ad-874e-a134f91c6594",
    title: "Welcome to Vantage Lane",
    template: "image",
    minutes: 2,
    mediaId: "2d5a7b5f-92c7-44f7-84b1-7e2b577bffdd",
    statement: "Every journey begins before the passenger enters the vehicle.",
    paragraphs: [
      "Welcome to Vantage Lane.",
      "As a Vantage Lane chauffeur, you represent our company from the moment you accept a booking until the journey is complete.",
      "Our passengers may be travelling to an important business meeting, arriving in London after a long flight or celebrating a special occasion.",
      "Whatever their circumstances, they should feel comfortable, respected and in capable hands.",
      "Every detail matters. Your appearance, your punctuality, the condition of your vehicle, the way you communicate and your ability to recognise when a passenger prefers silence.",
      "Throughout this Academy, you will learn how to deliver the Vantage Lane standard through five core principles.",
      "Professionalism — Take pride in your appearance and conduct.",
      "Punctuality — Prepare ahead and respect every passenger’s time.",
      "Discretion — Protect passenger privacy and confidentiality.",
      "Safety — Make responsible decisions throughout every journey.",
      "Hospitality — Anticipate individual needs without being intrusive.",
      "Our ambition is simple. Every passenger should feel confident choosing Vantage Lane again.",
      "Welcome to the team.",
    ],
  },
};

export function findPreparedLesson(key: unknown, courseId: string, moduleId?: string): PreparedLesson | null {
  if (typeof key !== "string" || !Object.prototype.hasOwnProperty.call(PREPARED_LESSONS, key)) return null;
  const lesson = PREPARED_LESSONS[key];
  return lesson.courseId === courseId && (moduleId === undefined || lesson.moduleId === moduleId) ? lesson : null;
}

const normalise = (title: unknown) => (typeof title === "string" ? title.replace(/\s+/g, " ").trim().toLowerCase() : "");

/** A lesson in the target module with the prepared title, or the submitted one, counts as already saved. */
export function findSavedPreparedLesson<T extends { title: string }>(lesson: PreparedLesson, lessons: T[], submittedTitle?: unknown): T | null {
  const titles = [normalise(lesson.title), normalise(submittedTitle)].filter(Boolean);
  return lessons.find((item) => titles.includes(normalise(item.title))) ?? null;
}

export function preparedLessonDraft(lesson: PreparedLesson, course: CourseBuilderView): LessonDraft {
  const draft = newLessonDraft(lesson.template);
  return {
    ...draft,
    title: lesson.title,
    minutes: lesson.minutes,
    media: mediaChoiceFromView(lesson.mediaId, course.mediaLibrary.find((item) => item.id === lesson.mediaId) ?? null),
    content: { ...draft.content, statement: lesson.statement, body: lesson.paragraphs.join("\n\n") },
  };
}
