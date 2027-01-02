/**
 * Commands for publishing, enrolment and progress.
 * On VL NEW each command is one atomic database function (migration 006).
 * The fixture store mirrors those rules for local fixtures and tests only.
 */
import { evaluateLessonAnswer, practiceForAnswer } from "../assessment";
import type { AcademyStoreSnapshot, CourseRecord, EnrolmentRecord, LessonProgressRecord } from "../domain";
import { isAcademyHostedRepositoryEnabled } from "../gate";
import { contentHashForVersion } from "../hash";
import { createUuid, nowIso } from "../ids";
import { enrolCourses, indexLearning, isLearningLesson, people } from "../learning";
import { checkQuestions } from "../programme/bank";
import { getAcademyRepository } from "../repository";
import { buildDraftChanges } from "../repository/draft-changes";
import { hostedLifecycleCommand, hostedLifecycleReady, readHostedLearnerSnapshot } from "../repository/supabase-commands";
import { academyCommandContext, academyUsesDatabase, getAcademyCommandRepository } from "../runtime";
import { AcademyServiceError, appendAudit, lessonsForVersion } from "./helpers";

export const LIFECYCLE_PENDING = "Publishing and enrolment are paused until the Academy publishing migration is approved and applied.";

export type ProgressAction = "open" | "answer" | "complete";
export type ProgressInput = { authUserId: string; personId: string; enrolmentId: string; lessonId: string; action: ProgressAction; answerId: string | null; checked: string[] };
export type ProgressResult = { status: "in_progress" | "completed"; duplicate: boolean; correct: boolean | null; module_completed?: boolean; enrolment_completed?: boolean };
export type EnrolResult = { person_id: string; enrolment_id: string; outcome: "enrolled" | "skipped" };

export type LifecycleStore = {
  scoped: boolean;
  read(): Promise<AcademyStoreSnapshot>;
  /** Rows needed by one learner. */
  readFor(personId: string): Promise<AcademyStoreSnapshot>;
  unavailable(): Promise<string | null>;
  publish(s: AcademyStoreSnapshot, courseId: string, versionId: string): Promise<unknown>;
  newDraft(courseId: string, sourceId: string): Promise<unknown>;
  archive(courseId: string, expectedId: string): Promise<unknown>;
  enrol(courseId: string, versionId: string, who: Array<{ id: string; kind: "driver" | "learner" }>, recertify: boolean): Promise<EnrolResult[]>;
  withdraw(enrolmentId: string): Promise<unknown>;
  progress(input: ProgressInput): Promise<ProgressResult>;
};

const fail = (message: string, status = 409): never => { throw new AcademyServiceError(message, status); };

export function lifecycleStore(organizationId: string, actor: string | null): LifecycleStore {
  if (!academyUsesDatabase()) return fixtureStore(actor ?? "learner");
  const repo = getAcademyCommandRepository();
  const ctx = academyCommandContext(organizationId, actor);
  const hosted = isAcademyHostedRepositoryEnabled();
  const unavailable = async () => (hosted && (await hostedLifecycleReady()) ? null : LIFECYCLE_PENDING);
  const run = async <T>(fn: string, args: Record<string, unknown>) => {
    const reason = await unavailable();
    if (reason) fail(reason, 503);
    return hostedLifecycleCommand<T>(organizationId, fn, args);
  };
  const admin = <T>(fn: string, args: Record<string, unknown>) => run<T>(fn, { p_actor_user_id: actor, ...args });
  return {
    scoped: true,
    read: () => repo.readSnapshot(ctx),
    readFor: (personId) => (hosted ? readHostedLearnerSnapshot(organizationId, personId) : repo.readSnapshot(ctx)),
    unavailable,
    publish: (s, courseId, versionId) => admin("academy_publish_version", {
      p_course_id: courseId, p_version_id: versionId,
      p_expected: { ...buildDraftChanges(s, s, versionId, { exact: true }).expected, version_updated_at: s.versions.find((v) => v.id === versionId)!.updatedAt },
    }),
    newDraft: (courseId, sourceId) => admin("academy_create_version_draft", { p_course_id: courseId, p_source_version_id: sourceId }),
    archive: (courseId, expectedId) => admin("academy_archive_course", { p_course_id: courseId, p_expected_version_id: expectedId }),
    enrol: (courseId, versionId, who, recertify) => admin("academy_enrol", {
      p_course_id: courseId, p_version_id: versionId, p_recertify: recertify,
      p_people: who.map((p) => (p.kind === "driver" ? { driver_id: p.id } : { learner_id: p.id })),
    }),
    withdraw: (enrolmentId) => admin("academy_withdraw_enrolment", { p_enrolment_id: enrolmentId }),
    progress: (i) => run("academy_record_progress", {
      p_auth_user_id: i.authUserId, p_enrolment_id: i.enrolmentId, p_lesson_id: i.lessonId, p_action: i.action, p_answer_id: i.answerId, p_checked: i.checked,
    }),
  };
}

let clock = 0;
/** Strictly increasing, like clock_timestamp() in the database. */
const tick = () => new Date((clock = Math.max(Date.parse(nowIso()), clock + 1))).toISOString();

function fixtureStore(actor: string): LifecycleStore {
  const repo = getAcademyRepository();
  const tx = async <T>(fn: (s: AcademyStoreSnapshot, log: (action: string, objectType: string, objectId: string, metadata?: Record<string, string | number | boolean | null>) => void, now: string) => T) => {
    const s = structuredClone(repo.read());
    const out = fn(s, (action, objectType, objectId, metadata) => appendAudit(s, { actor, action, objectType, objectId, metadata }), tick());
    repo.write(s);
    return out;
  };
  const courseOf = (s: AcademyStoreSnapshot, id: string): CourseRecord => s.courses.find((c) => c.id === id) ?? fail("Course not found.", 404);
  const versionOf = (s: AcademyStoreSnapshot, id: string | null) => s.versions.find((v) => v.id === id) ?? fail("Course version not found.", 404);
  return {
    scoped: false,
    read: async () => structuredClone(repo.read()),
    readFor: async () => structuredClone(repo.read()),
    unavailable: async () => null,
    publish: (seen, courseId, versionId) => tx((s, log, now) => {
      const c = courseOf(s, courseId);
      if (c.status === "archived" || c.currentDraftVersionId !== versionId) fail("This draft is no longer the current draft.");
      const v = versionOf(s, versionId);
      const hash = contentHashForVersion(v, s.modules, s.lessons);
      if (hash !== contentHashForVersion(versionOf(seen, versionId), seen.modules, seen.lessons)) fail("The course changed in another window.");
      const previous = c.currentPublishedVersionId;
      if (previous) {
        Object.assign(versionOf(s, previous), { status: "superseded", updatedAt: now });
        log("course.supersede", "course_version", previous, { courseId, supersededBy: v.id });
      }
      Object.assign(v, { status: "published", contentHash: hash, publishedAt: now, updatedAt: now });
      Object.assign(c, { status: "published", currentPublishedVersionId: v.id, currentDraftVersionId: null, updatedAt: now });
      log("course.publish", "course_version", v.id, { courseId, versionNumber: v.versionNumber, contentHash: hash, previousVersionId: previous });
      return { version_id: v.id, version_number: v.versionNumber, content_hash: hash };
    }),
    newDraft: (courseId, sourceId) => tx((s, log, now) => {
      const c = courseOf(s, courseId);
      if (c.status !== "published") fail("Only a published course can get a new draft.");
      if (c.currentDraftVersionId) fail("This course already has a draft.");
      if (c.currentPublishedVersionId !== sourceId) fail("The published version has changed.");
      const id = createUuid();
      const number = Math.max(...s.versions.filter((v) => v.courseId === courseId).map((v) => v.versionNumber)) + 1;
      s.versions.push({ ...versionOf(s, sourceId), id, versionNumber: number, status: "draft", contentHash: null, publishedAt: null, createdAt: now, updatedAt: now });
      const map = new Map<string, string>();
      for (const m of s.modules.filter((x) => x.courseVersionId === sourceId)) {
        map.set(m.id, createUuid());
        s.modules.push({ ...m, id: map.get(m.id)!, courseVersionId: id });
      }
      for (const l of s.lessons.filter((x) => x.courseVersionId === sourceId)) s.lessons.push({ ...structuredClone(l), id: createUuid(), moduleId: map.get(l.moduleId)!, courseVersionId: id, createdAt: now, updatedAt: now });
      Object.assign(c, { currentDraftVersionId: id, updatedAt: now });
      log("course.new_draft", "course_version", id, { courseId, versionNumber: number, sourceVersionId: sourceId });
      return { version_id: id, version_number: number };
    }),
    archive: (courseId, expectedId) => tx((s, log, now) => {
      const c = courseOf(s, courseId);
      if (c.status === "archived") fail("This course is already archived.");
      if ((c.currentDraftVersionId ?? c.currentPublishedVersionId) !== expectedId) fail("The course has changed.");
      if (c.currentPublishedVersionId) Object.assign(versionOf(s, c.currentPublishedVersionId), { status: "archived", updatedAt: now });
      log("course.archive", "course", courseId, { courseId, previousStatus: c.status });
      Object.assign(c, { status: "archived", updatedAt: now });
      return { course_id: courseId, status: "archived" };
    }),
    enrol: (courseId, versionId, who, recertify) => tx((s, log, now) => {
      courseOf(s, courseId);
      if (!enrolCourses(s).some((c) => c.id === courseId && c.versionId === versionId)) fail("Enrolment needs the current published version.");
      return who.map((p): EnrolResult => {
        const ix = indexLearning(s);
        const person = people(ix).find((x) => x.id === p.id && x.kind === p.kind);
        if (!person || person.blocked) fail("A selected person is not available for enrolment.", 422);
        const previous = (ix.enrolments.get(p.id) ?? []).filter((e) => e.courseId === courseId).sort((a, b) => (b.cycleNumber ?? 1) - (a.cycleNumber ?? 1))[0];
        if (recertify && (!previous || previous.status === "active" || previous.status === "invited")) fail("A new cycle needs a finished or closed enrolment.");
        if (!recertify && previous) return { person_id: p.id, enrolment_id: previous.id, outcome: "skipped" };
        const e: EnrolmentRecord = {
          id: createUuid(), organizationId: courseOf(s, courseId).organizationId, courseId, courseVersionId: versionId, learnerKey: p.id,
          driverId: p.kind === "driver" ? p.id : null, learnerId: p.kind === "learner" ? p.id : null,
          cycleNumber: (previous ? previous.cycleNumber ?? 1 : 0) + 1, status: "active", completedAt: null, createdAt: now, updatedAt: now,
        };
        s.enrolments.push(e);
        log(recertify ? "enrolment.recertify" : "enrolment.create", "enrolment", e.id, { courseId, versionId, cycleNumber: e.cycleNumber! });
        return { person_id: p.id, enrolment_id: e.id, outcome: "enrolled" };
      });
    }),
    withdraw: (id) => tx((s, log, now) => {
      const e = s.enrolments.find((x) => x.id === id) ?? fail("Enrolment not found.", 404);
      if (e.status !== "active" && e.status !== "invited") fail("This enrolment is already closed.");
      Object.assign(e, { status: "withdrawn", updatedAt: now });
      log("enrolment.withdraw", "enrolment", id, { courseId: e.courseId });
      return { enrolment_id: id, status: "withdrawn" };
    }),
    progress: (i) => tx((s, log, now): ProgressResult => {
      const ix = indexLearning(s);
      const e = (ix.enrolments.get(i.personId) ?? []).find((x) => x.id === i.enrolmentId) ?? fail("Enrolment not found.", 404);
      if (e.status === "withdrawn" || e.status === "expired") fail("This enrolment is closed.");
      const all = lessonsForVersion(s, e.courseVersionId);
      const l = all.find((x) => x.id === i.lessonId) ?? fail("Lesson not found.", 404);
      if (!isLearningLesson(l)) fail("Exams and certificates are not available yet.");
      const questions = checkQuestions(l.content);
      let correct: boolean | null = null;
      const q = practiceForAnswer(l.content, i.answerId);
      if (i.action === "answer") {
        if (!q?.answers.some((a) => a.id === i.answerId)) fail("Choose one of the listed answers.", 422);
        correct = evaluateLessonAnswer(l.content, i.answerId).correct;
      }
      let row = s.progress.find((r) => r.enrolmentId === e.id && r.lessonId === l.id);
      if (row?.status === "completed" || e.status === "completed") return { status: "completed", duplicate: true, correct };
      if (e.status === "invited") Object.assign(e, { status: "active", updatedAt: now });
      if (!row) {
        if (!s.progress.some((r) => r.enrolmentId === e.id)) log("enrolment.start", "enrolment", e.id, { courseId: e.courseId });
        row = { id: createUuid(), enrolmentId: e.id, lessonId: l.id, status: "in_progress", selectedAnswerId: null, lastResultCorrect: null, answers: {}, completedAt: null, updatedAt: now } as LessonProgressRecord;
        s.progress.push(row);
      }
      Object.assign(row, { status: "in_progress", updatedAt: now });
      const result: ProgressResult = { status: "in_progress", duplicate: false, correct, module_completed: false, enrolment_completed: false };
      if (i.action === "answer") Object.assign(row, { selectedAnswerId: i.answerId, lastResultCorrect: correct, answers: { ...row.answers, ...(correct ? { [q!.id]: i.answerId! } : {}) } });
      if (i.action !== "complete") return result;
      if (questions.some((x) => row!.answers?.[x.id] !== x.correctAnswerId)) fail("Answer every question correctly before completing this lesson.", 422);
      if ((l.content.checklist?.items ?? []).some((x) => x.required !== false && !i.checked.includes(x.id))) fail("Complete every required checklist item before continuing.", 422);
      Object.assign(row, { status: "completed", completedAt: now });
      const done = new Set(s.progress.filter((r) => r.enrolmentId === e.id && r.status === "completed").map((r) => r.lessonId));
      const learning = all.filter(isLearningLesson);
      result.status = "completed";
      result.module_completed = learning.filter((x) => x.moduleId === l.moduleId).every((x) => done.has(x.id));
      if (result.module_completed) log("module.complete", "enrolment", e.id, { courseId: e.courseId, moduleId: l.moduleId });
      if (learning.every((x) => done.has(x.id))) {
        const hasExam = all.some((x) => x.template === "final_assessment");
        log("enrolment.material_complete", "enrolment", e.id, { courseId: e.courseId, examRequired: hasExam });
        if (!hasExam) {
          Object.assign(e, { status: "completed", completedAt: now, updatedAt: now });
          log("enrolment.complete", "enrolment", e.id, { courseId: e.courseId });
          result.enrolment_completed = true;
        }
      }
      return result;
    }),
  };
}
