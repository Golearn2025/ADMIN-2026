import { evaluateLessonAnswer } from "../assessment";
import type { CourseProgressView, MediaView, PlayerLessonView, PracticeFeedbackView } from "../contracts";
import type { AcademyStoreSnapshot } from "../domain";
import type { AcademyAccessContext } from "../facade";
import { enrolCourses, enrolmentDetail, enrolmentView, indexLearning, isLearningLesson, learnerProfile, learnerRows, learningCounts, people, type EnrolmentDetail, type LearningOverview } from "../learning";
import { resolveOptionalMedia } from "../media";
import { parseStoredMediaUrl } from "../media-library/framing";
import { checkQuestions } from "../programme/bank";
import { asTrimmedString } from "../validation/shared";
import { AcademyServiceError, toPlayerLesson } from "./helpers";
import { lifecycleStore, type ProgressAction } from "./lifecycle-store";

const adminStore = (ctx: AcademyAccessContext) => lifecycleStore(ctx.organizationId, ctx.actorUserId);

export async function getLearning(ctx: AcademyAccessContext): Promise<LearningOverview> {
  const store = adminStore(ctx);
  const [s, unavailable] = await Promise.all([store.read(), store.unavailable()]);
  const rows = learnerRows(indexLearning(s));
  return { unavailable, counts: learningCounts(rows), courses: enrolCourses(s), rows };
}

export async function getLearnerProfile(ctx: AcademyAccessContext, id: string) {
  const store = adminStore(ctx);
  const [s, unavailable] = await Promise.all([store.read(), store.unavailable()]);
  const profile = learnerProfile(indexLearning(s), id, unavailable);
  if (!profile) throw new AcademyServiceError("Learner not found.", 404);
  return profile;
}

export type EnrolOutcome = { enrolled: number; skipped: number; results: Array<{ id: string; name: string; enrolmentId: string; outcome: "enrolled" | "skipped" }> };

/** Individual and bulk enrolment, new cycles and withdrawal. */
export async function changeEnrolments(ctx: AcademyAccessContext, body: Record<string, unknown>) {
  if (body.confirmed !== true) throw new AcademyServiceError("Confirm this action first.", 400);
  const store = adminStore(ctx);
  const reason = await store.unavailable();
  if (reason) throw new AcademyServiceError(reason, 503);
  const s = await store.read();
  if (body.action === "withdraw") {
    const e = s.enrolments.find((x) => x.id === body.enrolmentId);
    if (!e) throw new AcademyServiceError("Enrolment not found.", 404);
    await store.withdraw(e.id);
    return { withdrawn: e.id };
  }
  if (body.action !== "enrol" && body.action !== "recertify") throw new AcademyServiceError("Unknown action.", 400);
  const recertify = body.action === "recertify";
  const course = enrolCourses(s).find((c) => c.id === body.courseId);
  if (!course) throw new AcademyServiceError("Enrolment needs a published course.", 409);
  if (body.versionId !== undefined && body.versionId !== course.versionId) throw new AcademyServiceError("A newer version of this course was published. Reload the page and try again.", 409);
  const ids = [...new Set(Array.isArray(body.personIds) ? body.personIds : [])];
  if (!ids.length || ids.length > 200 || (recertify && ids.length > 1)) throw new AcademyServiceError(recertify ? "Choose one learner." : "Choose between 1 and 200 learners.", 400);
  const everyone = new Map(people(indexLearning(s)).map((p) => [p.id, p]));
  const chosen = ids.map((id) => {
    const p = typeof id === "string" ? everyone.get(id) : undefined;
    if (!p) throw new AcademyServiceError("A selected learner was not found.", 404);
    if (p.blocked) throw new AcademyServiceError(`${p.displayName} cannot be enrolled: ${p.blocked.toLowerCase()}.`, 422);
    return p;
  });
  const out = await store.enrol(course.id, course.versionId, chosen.map(({ id, kind }) => ({ id, kind })), recertify);
  const results = out.map((r) => ({ id: r.person_id, name: everyone.get(r.person_id)?.displayName ?? "", enrolmentId: r.enrolment_id, outcome: r.outcome }));
  const enrolled = results.filter((r) => r.outcome === "enrolled").length;
  return { enrolled, skipped: results.length - enrolled, results } satisfies EnrolOutcome;
}

/* ---------- Learner journey ---------- */

/** Built only from a verified sign-in. */
export type LearnerContext = { organizationId: string; authUserId: string; personId: string };
export type LearnerCourse = EnrolmentDetail & { description: string; cover: MediaView | null; minutes: number };
export type LearnerLesson = { lesson: PlayerLessonView; completed: boolean; answered: number; nextLessonId: string | null; moduleId: string };
export type LearnerCompletion = { progress: CourseProgressView; moduleCompleted: boolean; courseCompleted: boolean; duplicate: boolean; nextLessonId: string | null };

async function mine(ctx: LearnerContext) {
  const store = lifecycleStore(ctx.organizationId, null);
  const reason = await store.unavailable();
  if (reason) throw new AcademyServiceError("Academy is not available yet.", 503);
  const s = await store.readFor(ctx.personId);
  const ix = indexLearning(s);
  const own = (ix.enrolments.get(ctx.personId) ?? []).filter((e) => e.status !== "withdrawn" && e.status !== "expired");
  return { store, s, ix, own };
}

async function owned(ctx: LearnerContext, enrolmentId: string) {
  const m = await mine(ctx);
  const e = m.own.find((x) => x.id === enrolmentId);
  const v = e && m.ix.versions.get(e.courseVersionId);
  if (!e || !v || !v.version.publishedAt) throw new AcademyServiceError("Course not found.", 404);
  return { ...m, e, v };
}

/** Stored photographs go through the enrolment-scoped route. */
function learnerMedia(media: MediaView | null, enrolmentId: string): MediaView | null {
  if (!media || !parseStoredMediaUrl(media.src)) return media;
  return { ...media, src: `/api/academy/learn/${enrolmentId}/media/${media.id}`, webpSrc: null };
}

export async function listMyCourses(ctx: LearnerContext) {
  const { ix, own } = await mine(ctx);
  return { courses: own.map((e) => enrolmentView(ix, e)).sort((a, b) => Date.parse(b.enrolledAt) - Date.parse(a.enrolledAt)) };
}

export async function getMyCourse(ctx: LearnerContext, enrolmentId: string): Promise<LearnerCourse> {
  const { s, ix, e, v } = await owned(ctx, enrolmentId);
  const { history: _h, ...detail } = enrolmentDetail(ix, e);
  void _h;
  return { ...detail, history: [], description: v.version.description, minutes: v.version.estimatedDurationMinutes, cover: learnerMedia(resolveOptionalMedia(v.version.coverMediaId, s.media, v.version.coverObjectPosition), e.id) };
}

function nextAfter(s: AcademyStoreSnapshot, lessons: Array<{ id: string }>, enrolmentId: string, lessonId: string) {
  const done = new Set(s.progress.filter((r) => r.enrolmentId === enrolmentId && r.status === "completed").map((r) => r.lessonId));
  const i = lessons.findIndex((l) => l.id === lessonId);
  return [...lessons.slice(i + 1), ...lessons.slice(0, Math.max(i, 0))].find((l) => !done.has(l.id))?.id ?? null;
}

async function ownedLesson(ctx: LearnerContext, enrolmentId: string, lessonId: string) {
  const o = await owned(ctx, enrolmentId);
  const l = o.s.lessons.find((x) => x.id === lessonId && x.courseVersionId === o.e.courseVersionId);
  if (!l) throw new AcademyServiceError("Lesson not found.", 404);
  if (!isLearningLesson(l)) throw new AcademyServiceError("Exams and certificates are not available yet.", 409);
  return { ...o, l };
}

/** Opening a lesson records it as the place to resume. */
export async function openMyLesson(ctx: LearnerContext, enrolmentId: string, lessonId: string): Promise<LearnerLesson> {
  const { store, s, ix, e, v, l } = await ownedLesson(ctx, enrolmentId, lessonId);
  await store.progress({ authUserId: ctx.authUserId, personId: ctx.personId, enrolmentId: e.id, lessonId: l.id, action: "open", answerId: null, checked: [] });
  const row = (ix.progress.get(e.id) ?? []).find((r) => r.lessonId === l.id);
  const view = toPlayerLesson(s, l, e.id);
  const questions = checkQuestions(l.content);
  const firstOpen = questions.findIndex((q) => row?.answers?.[q.id] !== q.correctAnswerId);
  const siblings = v.lessons.filter((x) => x.moduleId === l.moduleId);
  return {
    lesson: { ...view, number: siblings.findIndex((x) => x.id === l.id) + 1, totalLessons: siblings.length, moduleTitle: view.moduleTitle.replace(/^\d+\s/, ""), media: learnerMedia(view.media, e.id), progress: enrolmentView(ix, e).progress },
    completed: row?.status === "completed", answered: firstOpen < 0 ? questions.length : firstOpen,
    nextLessonId: nextAfter(s, v.lessons, e.id, l.id), moduleId: l.moduleId,
  };
}

export async function recordMyProgress(ctx: LearnerContext, enrolmentId: string, lessonId: string, body: Record<string, unknown>): Promise<PracticeFeedbackView | LearnerCompletion> {
  const action = body.action as ProgressAction;
  if (action !== "answer" && action !== "complete") throw new AcademyServiceError("Unknown action.", 400);
  const { store, e, l } = await ownedLesson(ctx, enrolmentId, lessonId);
  const answerId = action === "answer" ? asTrimmedString(body.answerId) : null;
  if (action === "answer" && !checkQuestions(l.content).some((q) => q.answers.some((a) => a.id === answerId))) throw new AcademyServiceError("Choose one of the listed answers.", 422);
  const sent = new Set(Array.isArray(body.checkedItemIds) ? body.checkedItemIds : []);
  const checked = (l.content.checklist?.items ?? []).map((i) => i.id).filter((id) => sent.has(id));
  const r = await store.progress({ authUserId: ctx.authUserId, personId: ctx.personId, enrolmentId: e.id, lessonId: l.id, action, answerId, checked });
  if (action === "answer") {
    const feedback = evaluateLessonAnswer(l.content, answerId);
    return { ...feedback, correct: r.correct === true };
  }
  const after = await owned(ctx, enrolmentId);
  return {
    progress: enrolmentView(after.ix, after.e).progress, moduleCompleted: Boolean(r.module_completed), courseCompleted: Boolean(r.enrolment_completed),
    duplicate: r.duplicate, nextLessonId: nextAfter(after.s, after.v.lessons, e.id, l.id),
  };
}

/** Only photographs used by the enrolled version can be opened. */
export async function assertMyMedia(ctx: LearnerContext, enrolmentId: string, mediaId: string) {
  const { s, e, v } = await owned(ctx, enrolmentId);
  const used = v.version.coverMediaId === mediaId || s.lessons.some((l) => l.courseVersionId === e.courseVersionId && l.mediaId === mediaId);
  if (!mediaId || !used) throw new AcademyServiceError("Photograph not found.", 404);
}
