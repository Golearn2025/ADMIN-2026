/** Optimistic concurrency for Studio. A revision covers editable content only, so reordering never conflicts. */
import { createHash } from "crypto";
import type { AcademyStoreSnapshot, CourseVersionRecord, LessonRecord, ModuleRecord } from "../domain";
import { bankLesson, syncBank } from "../programme/bank";
import { normaliseLessonContent } from "../validation/lesson";
import { AcademyServiceError } from "./helpers";

function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(v ?? null);
}
const hash = (v: unknown) => createHash("sha256").update(canonical(v)).digest("hex").slice(0, 32);

export const lessonRevision = (l: LessonRecord) => hash([l.id, l.title, l.template, l.minutes, l.icon, l.mediaId, l.mediaObjectPosition ?? null, normaliseLessonContent(l.content)]);
export const moduleRevision = (m: ModuleRecord) => hash([m.id, m.title, m.summary]);
export const courseRevision = (v: CourseVersionRecord) =>
  hash([v.id, v.title, v.description, v.coverMediaId, v.coverObjectPosition ?? null, v.category, v.audience, v.estimatedDurationMinutes, v.required, v.language]);

export const CONFLICT_MESSAGE = "This was changed in another window. Your edits are still here. Copy anything you need, then reload the page to see the latest version.";

export function assertRevision(expected: unknown, actual: string, required = false) {
  if (expected === undefined || expected === null || expected === "") {
    if (required) throw new AcademyServiceError("This page is out of date. Reload it and try again.", 428);
    return;
  }
  if (expected !== actual) throw new AcademyServiceError(CONFLICT_MESSAGE, 409);
}

export const bankLinked = (snapshot: AcademyStoreSnapshot, lesson: LessonRecord) =>
  lesson.template === "knowledge_check" && Boolean(bankLesson(snapshot.lessons, lesson.courseVersionId));

/** Call after any Studio change to a lesson. */
export function afterLessonWrite(snapshot: AcademyStoreSnapshot, versionId: string, editedId?: string) {
  syncBank(snapshot, versionId, { editedId, now: new Date().toISOString() });
}
