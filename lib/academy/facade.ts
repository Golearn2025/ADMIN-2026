import type { CourseWriteInput, LessonWriteInput, ModuleWriteInput } from "./contracts";
import { academyUsesLocalDatabase } from "./runtime";
import {
  addLesson,
  addModule,
  createCourse,
  createLocalPublishedSnapshot,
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
  dbCreateLocalPublishedSnapshot,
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
import { isAcademyLocalSimulationEnabled } from "./gate";

export type AcademyAccessContext = {
  organizationId: string;
  actorUserId: string;
};

export async function academyOverview(ctx: AcademyAccessContext) {
  if (academyUsesLocalDatabase()) return dbGetAcademyOverview(ctx.organizationId, ctx.actorUserId);
  return getAcademyOverview();
}

export async function academyListCourses(
  ctx: AcademyAccessContext,
  query?: { q?: string; status?: string; page?: number; pageSize?: number }
) {
  if (academyUsesLocalDatabase()) return dbListCourses(ctx.organizationId, ctx.actorUserId, query);
  return listCourses(query);
}

export async function academyCreateCourse(ctx: AcademyAccessContext, input: CourseWriteInput) {
  if (academyUsesLocalDatabase()) return dbCreateCourse(ctx.organizationId, ctx.actorUserId, input);
  return createCourse(input, ctx.actorUserId);
}

export async function academyGetCourse(ctx: AcademyAccessContext, courseId: string) {
  if (academyUsesLocalDatabase()) return dbGetCourseBuilder(ctx.organizationId, ctx.actorUserId, courseId);
  return getCourseBuilder(courseId);
}

export async function academyUpdateCourse(ctx: AcademyAccessContext, courseId: string, input: CourseWriteInput) {
  if (academyUsesLocalDatabase()) return dbUpdateCourse(ctx.organizationId, ctx.actorUserId, courseId, input);
  return updateCourse(courseId, input, ctx.actorUserId);
}

export async function academyDuplicateCourse(ctx: AcademyAccessContext, courseId: string) {
  if (academyUsesLocalDatabase()) return dbDuplicateCourse(ctx.organizationId, ctx.actorUserId, courseId);
  return duplicateCourse(courseId, ctx.actorUserId);
}

export async function academyPublishSnapshot(ctx: AcademyAccessContext, courseId: string) {
  if (academyUsesLocalDatabase()) return dbCreateLocalPublishedSnapshot(ctx.organizationId, ctx.actorUserId, courseId);
  return createLocalPublishedSnapshot(courseId, ctx.actorUserId);
}

export async function academyAddModule(ctx: AcademyAccessContext, courseId: string, input: ModuleWriteInput) {
  if (academyUsesLocalDatabase()) return dbAddModule(ctx.organizationId, ctx.actorUserId, courseId, input);
  return addModule(courseId, input, ctx.actorUserId);
}

export async function academyReorderModules(ctx: AcademyAccessContext, courseId: string, orderedIds: unknown) {
  if (academyUsesLocalDatabase()) return dbReorderModules(ctx.organizationId, ctx.actorUserId, courseId, orderedIds);
  return reorderModules(courseId, orderedIds, ctx.actorUserId);
}

export async function academyUpdateModule(
  ctx: AcademyAccessContext,
  courseId: string,
  moduleId: string,
  input: ModuleWriteInput
) {
  if (academyUsesLocalDatabase()) return dbUpdateModule(ctx.organizationId, ctx.actorUserId, courseId, moduleId, input);
  return updateModule(courseId, moduleId, input, ctx.actorUserId);
}

export async function academyAddLesson(
  ctx: AcademyAccessContext,
  courseId: string,
  moduleId: string,
  input: LessonWriteInput
) {
  if (academyUsesLocalDatabase()) return dbAddLesson(ctx.organizationId, ctx.actorUserId, courseId, moduleId, input);
  return addLesson(courseId, moduleId, input, ctx.actorUserId);
}

export async function academyReorderLessons(
  ctx: AcademyAccessContext,
  courseId: string,
  moduleId: string,
  orderedIds: unknown
) {
  if (academyUsesLocalDatabase()) return dbReorderLessons(ctx.organizationId, ctx.actorUserId, courseId, moduleId, orderedIds);
  return reorderLessons(courseId, moduleId, orderedIds, ctx.actorUserId);
}

export async function academyDuplicateLesson(ctx: AcademyAccessContext, courseId: string, lessonId: string) {
  if (academyUsesLocalDatabase()) return dbDuplicateLesson(ctx.organizationId, ctx.actorUserId, courseId, lessonId);
  return duplicateLesson(courseId, lessonId, ctx.actorUserId);
}

export async function academyRemoveDraftLesson(ctx: AcademyAccessContext, courseId: string, lessonId: string) {
  if (academyUsesLocalDatabase()) return dbRemoveDraftLesson(ctx.organizationId, ctx.actorUserId, courseId, lessonId);
  return removeDraftLesson(courseId, lessonId, ctx.actorUserId);
}

export async function academyListLessons(
  ctx: AcademyAccessContext,
  query?: { q?: string; page?: number; pageSize?: number }
) {
  if (academyUsesLocalDatabase()) return dbListLessons(ctx.organizationId, ctx.actorUserId, query);
  return listLessons(query);
}

export async function academyGetLesson(ctx: AcademyAccessContext, lessonId: string) {
  if (academyUsesLocalDatabase()) return dbGetLessonBuilder(ctx.organizationId, ctx.actorUserId, lessonId);
  return getLessonBuilder(lessonId);
}

export async function academyUpdateLesson(ctx: AcademyAccessContext, lessonId: string, input: LessonWriteInput) {
  if (academyUsesLocalDatabase()) return dbUpdateLesson(ctx.organizationId, ctx.actorUserId, lessonId, input);
  return updateLesson(lessonId, input, ctx.actorUserId);
}

export async function academyListLearners(
  ctx: AcademyAccessContext,
  query?: { q?: string; kind?: string; status?: string; page?: number; pageSize?: number }
) {
  if (academyUsesLocalDatabase()) return dbListLearners(ctx.organizationId, ctx.actorUserId, query);
  return listLearners(query);
}

export async function academyGetLearner(ctx: AcademyAccessContext, identityId: string) {
  if (academyUsesLocalDatabase()) return dbGetLearnerDetail(ctx.organizationId, ctx.actorUserId, identityId);
  return getLearnerDetail(identityId);
}

export async function academyCreateLearner(
  ctx: AcademyAccessContext,
  input: { displayName?: unknown; status?: unknown }
) {
  if (academyUsesLocalDatabase()) return dbCreateExternalLearner(ctx.organizationId, ctx.actorUserId, input);
  return createExternalLearner(input, ctx.actorUserId);
}

export async function academyUpdateLearner(
  ctx: AcademyAccessContext,
  learnerId: string,
  input: { displayName?: unknown; status?: unknown }
) {
  if (academyUsesLocalDatabase()) return dbUpdateExternalLearner(ctx.organizationId, ctx.actorUserId, learnerId, input);
  return updateExternalLearner(learnerId, input, ctx.actorUserId);
}

export async function academyConvertLearner(ctx: AcademyAccessContext, learnerId: string, driverId: unknown) {
  if (academyUsesLocalDatabase()) return dbConvertLearnerToDriver(ctx.organizationId, ctx.actorUserId, learnerId, driverId);
  return convertLearnerToDriver(learnerId, driverId, ctx.actorUserId);
}

export async function academyEnrol(ctx: AcademyAccessContext, input: { courseId?: unknown; driverId?: unknown; learnerId?: unknown }) {
  if (academyUsesLocalDatabase()) return dbEnrolIdentity(ctx.organizationId, ctx.actorUserId, input);
  return enrolIdentity(input, ctx.actorUserId);
}

export async function academyRecertify(
  ctx: AcademyAccessContext,
  input: { courseId?: unknown; driverId?: unknown; learnerId?: unknown }
) {
  if (academyUsesLocalDatabase()) return dbStartRecertification(ctx.organizationId, ctx.actorUserId, input);
  return startRecertification(input, ctx.actorUserId);
}

export async function academyPreviewCourse(ctx: AcademyAccessContext, courseId: string) {
  if (academyUsesLocalDatabase()) return dbGetPreviewCourse(ctx.organizationId, ctx.actorUserId, courseId);
  return getPreviewCourse(courseId);
}

export async function academyPreviewLesson(ctx: AcademyAccessContext, courseId: string, lessonId: string) {
  if (academyUsesLocalDatabase()) return dbGetPreviewLesson(ctx.organizationId, ctx.actorUserId, courseId, lessonId);
  return getPreviewLesson(courseId, lessonId);
}

export async function academyPreviewAnswer(
  ctx: AcademyAccessContext,
  courseId: string,
  lessonId: string,
  answerId: unknown
) {
  if (academyUsesLocalDatabase()) {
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
  if (academyUsesLocalDatabase()) {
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
  if (!academyUsesLocalDatabase()) {
    throw new AcademyServiceError("Learning simulation requires local database persistence.", 409);
  }
  return dbSimulateProgress(ctx.organizationId, ctx.actorUserId, input);
}
