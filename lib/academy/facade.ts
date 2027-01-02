import type { CourseWriteInput, LessonWriteInput, ModuleWriteInput } from "./contracts";
import { academyUsesDatabase } from "./runtime";
import {
  addLesson,
  addModule,
  createCourse,
  duplicateCourse,
  duplicateLesson,
  getCourseBuilder,
  listCourses,
  removeDraftLesson,
  reorderLessons,
  reorderModules,
  updateCourse,
  updateModule,
} from "./services/courses";
import {
  dbAddLesson,
  dbAddModule,
  dbConvertLearnerToDriver,
  dbCreateCourse,
  dbCreateExternalLearner,
  dbDuplicateCourse,
  dbDuplicateLesson,
  dbEnrolIdentity,
  dbEvaluatePreviewAnswerForCourse,
  dbGetAcademyOverview,
  dbGetCourseBuilder,
  dbGetLearnerDetail,
  dbGetLessonBuilder,
  dbGetPreviewCourse,
  dbGetPreviewLesson,
  dbListCourses,
  dbListLearners,
  dbListLessons,
  dbRemoveDraftLesson,
  dbReorderLessons,
  dbReorderModules,
  dbSimulateProgress,
  dbStartRecertification,
  dbUpdateCourse,
  dbUpdateExternalLearner,
  dbUpdateLesson,
  dbUpdateModule,
} from "./services/database";
import {
  convertLearnerToDriver,
  createExternalLearner,
  enrolIdentity,
  getLearnerDetail,
  listLearners,
  startRecertification,
  updateExternalLearner,
} from "./services/learners";
import { getLessonBuilder, listLessons, updateLesson } from "./services/lessons";
import { getAcademyOverview } from "./services/overview";
import { completePreviewLesson, evaluatePreviewAnswer, getPreviewCourse, getPreviewLesson } from "./services/preview";
import { AcademyServiceError } from "./services/helpers";
import { isAcademyHostedRepositoryEnabled, isAcademyLocalDatabaseEnabled, isAcademyLocalSimulationEnabled } from "./gate";
import { indexLearning, learnerRows, learningCounts } from "./learning";
import { changeEnrolments, type EnrolOutcome } from "./services/learning";
import { lifecycleStore } from "./services/lifecycle-store";
import { draftBlockers } from "./services/programme";

export type AcademyAccessContext = {
  organizationId: string;
  actorUserId: string;
};

export async function academyOverview(ctx: AcademyAccessContext) {
  const [overview, snapshot] = await Promise.all([
    academyUsesDatabase() ? dbGetAcademyOverview(ctx.organizationId, ctx.actorUserId) : getAcademyOverview(),
    lifecycleStore(ctx.organizationId, ctx.actorUserId).read(),
  ]);
  return { ...overview, learning: learningCounts(learnerRows(indexLearning(snapshot))), publication: draftBlockers(snapshot) };
}

export async function academyListCourses(
  ctx: AcademyAccessContext,
  query?: { q?: string; status?: string; page?: number; pageSize?: number; all?: boolean }
) {
  if (academyUsesDatabase()) return dbListCourses(ctx.organizationId, ctx.actorUserId, query);
  return listCourses(query);
}

export async function academyCreateCourse(ctx: AcademyAccessContext, input: CourseWriteInput) {
  if (academyUsesDatabase()) return dbCreateCourse(ctx.organizationId, ctx.actorUserId, input);
  return createCourse(input, ctx.actorUserId);
}

export async function academyGetCourse(ctx: AcademyAccessContext, courseId: string) {
  if (academyUsesDatabase()) return dbGetCourseBuilder(ctx.organizationId, ctx.actorUserId, courseId);
  return getCourseBuilder(courseId);
}

export async function academyUpdateCourse(ctx: AcademyAccessContext, courseId: string, input: CourseWriteInput) {
  if (academyUsesDatabase()) return dbUpdateCourse(ctx.organizationId, ctx.actorUserId, courseId, input);
  return updateCourse(courseId, input, ctx.actorUserId);
}

export async function academyDuplicateCourse(ctx: AcademyAccessContext, courseId: string) {
  if (academyUsesDatabase()) return dbDuplicateCourse(ctx.organizationId, ctx.actorUserId, courseId);
  return duplicateCourse(courseId, ctx.actorUserId);
}

export async function academyAddModule(ctx: AcademyAccessContext, courseId: string, input: ModuleWriteInput) {
  if (academyUsesDatabase()) return dbAddModule(ctx.organizationId, ctx.actorUserId, courseId, input);
  return addModule(courseId, input, ctx.actorUserId);
}

export async function academyReorderModules(ctx: AcademyAccessContext, courseId: string, orderedIds: unknown) {
  if (academyUsesDatabase()) return dbReorderModules(ctx.organizationId, ctx.actorUserId, courseId, orderedIds);
  return reorderModules(courseId, orderedIds, ctx.actorUserId);
}

export async function academyUpdateModule(
  ctx: AcademyAccessContext,
  courseId: string,
  moduleId: string,
  input: ModuleWriteInput
) {
  if (academyUsesDatabase()) return dbUpdateModule(ctx.organizationId, ctx.actorUserId, courseId, moduleId, input);
  return updateModule(courseId, moduleId, input, ctx.actorUserId);
}

export async function academyAddLesson(
  ctx: AcademyAccessContext,
  courseId: string,
  moduleId: string,
  input: LessonWriteInput
) {
  if (academyUsesDatabase()) return dbAddLesson(ctx.organizationId, ctx.actorUserId, courseId, moduleId, input);
  return addLesson(courseId, moduleId, input, ctx.actorUserId);
}

export async function academyReorderLessons(
  ctx: AcademyAccessContext,
  courseId: string,
  moduleId: string,
  orderedIds: unknown
) {
  if (academyUsesDatabase()) return dbReorderLessons(ctx.organizationId, ctx.actorUserId, courseId, moduleId, orderedIds);
  return reorderLessons(courseId, moduleId, orderedIds, ctx.actorUserId);
}

export async function academyDuplicateLesson(ctx: AcademyAccessContext, courseId: string, lessonId: string) {
  if (academyUsesDatabase()) return dbDuplicateLesson(ctx.organizationId, ctx.actorUserId, courseId, lessonId);
  return duplicateLesson(courseId, lessonId, ctx.actorUserId);
}

export async function academyRemoveDraftLesson(ctx: AcademyAccessContext, courseId: string, lessonId: string) {
  if (academyUsesDatabase()) return dbRemoveDraftLesson(ctx.organizationId, ctx.actorUserId, courseId, lessonId);
  return removeDraftLesson(courseId, lessonId, ctx.actorUserId);
}

export async function academyListLessons(
  ctx: AcademyAccessContext,
  query?: { q?: string; page?: number; pageSize?: number; all?: boolean }
) {
  if (academyUsesDatabase()) return dbListLessons(ctx.organizationId, ctx.actorUserId, query);
  return listLessons(query);
}

export async function academyGetLesson(ctx: AcademyAccessContext, lessonId: string) {
  if (academyUsesDatabase()) return dbGetLessonBuilder(ctx.organizationId, ctx.actorUserId, lessonId);
  return getLessonBuilder(lessonId);
}

export async function academyUpdateLesson(ctx: AcademyAccessContext, lessonId: string, input: LessonWriteInput) {
  if (academyUsesDatabase()) return dbUpdateLesson(ctx.organizationId, ctx.actorUserId, lessonId, input);
  return updateLesson(lessonId, input, ctx.actorUserId);
}

export async function academyListLearners(
  ctx: AcademyAccessContext,
  query?: { q?: string; kind?: string; status?: string; page?: number; pageSize?: number }
) {
  if (academyUsesDatabase()) return dbListLearners(ctx.organizationId, ctx.actorUserId, query);
  return listLearners(query);
}

export async function academyGetLearner(ctx: AcademyAccessContext, identityId: string) {
  if (academyUsesDatabase()) return dbGetLearnerDetail(ctx.organizationId, ctx.actorUserId, identityId);
  return getLearnerDetail(identityId);
}

export async function academyCreateLearner(
  ctx: AcademyAccessContext,
  input: { displayName?: unknown; status?: unknown }
) {
  if (academyUsesDatabase()) return dbCreateExternalLearner(ctx.organizationId, ctx.actorUserId, input);
  return createExternalLearner(input, ctx.actorUserId);
}

export async function academyUpdateLearner(
  ctx: AcademyAccessContext,
  learnerId: string,
  input: { displayName?: unknown; status?: unknown }
) {
  if (academyUsesDatabase()) return dbUpdateExternalLearner(ctx.organizationId, ctx.actorUserId, learnerId, input);
  return updateExternalLearner(learnerId, input, ctx.actorUserId);
}

export async function academyConvertLearner(ctx: AcademyAccessContext, learnerId: string, driverId: unknown) {
  if (academyUsesDatabase()) return dbConvertLearnerToDriver(ctx.organizationId, ctx.actorUserId, learnerId, driverId);
  return convertLearnerToDriver(learnerId, driverId, ctx.actorUserId);
}

/** The original single-enrolment request, routed through the same command. */
async function single(ctx: AcademyAccessContext, input: { courseId?: unknown; driverId?: unknown; learnerId?: unknown }, action: "enrol" | "recertify") {
  if (Boolean(input.driverId) === Boolean(input.learnerId)) throw new AcademyServiceError("Enrolment must use either a driver or a learner identity.", 400);
  const out = (await changeEnrolments(ctx, { action, confirmed: true, courseId: input.courseId, personIds: [input.driverId || input.learnerId] })) as EnrolOutcome;
  if (!out.enrolled) throw new AcademyServiceError("This person already has an enrolment for this course.", 409);
  return { id: out.results[0].enrolmentId };
}

export async function academyEnrol(ctx: AcademyAccessContext, input: { courseId?: unknown; driverId?: unknown; learnerId?: unknown }) {
  if (isAcademyHostedRepositoryEnabled()) return single(ctx, input, "enrol");
  if (academyUsesDatabase()) return dbEnrolIdentity(ctx.organizationId, ctx.actorUserId, input);
  return enrolIdentity(input, ctx.actorUserId);
}

export async function academyRecertify(
  ctx: AcademyAccessContext,
  input: { courseId?: unknown; driverId?: unknown; learnerId?: unknown }
) {
  if (isAcademyHostedRepositoryEnabled()) return single(ctx, input, "recertify");
  if (academyUsesDatabase()) return dbStartRecertification(ctx.organizationId, ctx.actorUserId, input);
  return startRecertification(input, ctx.actorUserId);
}

export async function academyPreviewCourse(ctx: AcademyAccessContext, courseId: string) {
  if (academyUsesDatabase()) return dbGetPreviewCourse(ctx.organizationId, ctx.actorUserId, courseId);
  return getPreviewCourse(courseId);
}

export async function academyPreviewLesson(ctx: AcademyAccessContext, courseId: string, lessonId: string) {
  if (academyUsesDatabase()) return dbGetPreviewLesson(ctx.organizationId, ctx.actorUserId, courseId, lessonId);
  return getPreviewLesson(courseId, lessonId);
}

export async function academyPreviewAnswer(
  ctx: AcademyAccessContext,
  courseId: string,
  lessonId: string,
  answerId: unknown
) {
  if (academyUsesDatabase()) {
    return dbEvaluatePreviewAnswerForCourse(ctx.organizationId, ctx.actorUserId, courseId, lessonId, answerId);
  }
  return evaluatePreviewAnswer(courseId, lessonId, answerId);
}

export async function academyPreviewComplete(
  ctx: AcademyAccessContext,
  courseId: string,
  lessonId: string,
  checkedItemIds?: unknown
) {
  if (academyUsesDatabase()) {
    await dbGetPreviewLesson(ctx.organizationId, ctx.actorUserId, courseId, lessonId);
    return { preview: true, creditAwarded: false };
  }
  return completePreviewLesson(courseId, lessonId, checkedItemIds);
}

export async function academySimulate(
  ctx: AcademyAccessContext,
  input: {
    enrolmentId: string;
    lessonId: string;
    action: "open" | "answer" | "complete";
    answerId?: unknown;
    checkedItemIds?: unknown;
  }
) {
  if (!isAcademyLocalSimulationEnabled()) {
    throw new AcademyServiceError("Local learning simulation is disabled.", 403);
  }
  if (!isAcademyLocalDatabaseEnabled()) {
    throw new AcademyServiceError("Learning simulation requires disposable local database persistence.", 409);
  }
  return dbSimulateProgress(ctx.organizationId, ctx.actorUserId, input);
}
