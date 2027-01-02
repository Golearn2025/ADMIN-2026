import type {
  CourseListItem,
  CourseProgressView,
  LessonSummaryView,
  PlayerLessonView,
} from "../contracts";
import type {
  AcademyStoreSnapshot,
  CourseRecord,
  CourseVersionRecord,
  LessonRecord,
} from "../domain";
import { isProgrammeTemplate } from "../templates";
import { resolveOptionalMedia } from "../media";
import { calculateCourseProgress } from "../progress";
import { playerExtras, toPlayerPractice } from "../assessment";
import { lessonMedia } from "../programme/photos";
import { normaliseLessonContent } from "../validation/lesson";
import type { FieldError } from "../validation/shared";

export class AcademyServiceError extends Error {
  status: number;
  errors?: FieldError[];

  constructor(message: string, status = 400, errors?: FieldError[]) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

export function workingVersion(snapshot: AcademyStoreSnapshot, course: CourseRecord): CourseVersionRecord {
  const draft = course.currentDraftVersionId
    ? snapshot.versions.find((item) => item.id === course.currentDraftVersionId)
    : null;
  if (draft) return draft;
  const published = course.currentPublishedVersionId
    ? snapshot.versions.find((item) => item.id === course.currentPublishedVersionId)
    : null;
  if (published) return published;
  const latest = snapshot.versions
    .filter((item) => item.courseId === course.id)
    .sort((a, b) => b.versionNumber - a.versionNumber)[0];
  if (!latest) throw new AcademyServiceError("Course version is missing.", 404);
  return latest;
}

export function lessonsForVersion(snapshot: AcademyStoreSnapshot, versionId: string): LessonRecord[] {
  const modules = snapshot.modules
    .filter((item) => item.courseVersionId === versionId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return modules.flatMap((module) =>
    snapshot.lessons
      .filter((lesson) => lesson.moduleId === module.id)
      .sort((a, b) => a.sortOrder - b.sortOrder)
  );
}

export function toCourseListItem(snapshot: AcademyStoreSnapshot, course: CourseRecord): CourseListItem {
  const version = workingVersion(snapshot, course);
  return {
    id: course.id,
    code: course.code,
    title: version.title,
    category: version.category,
    audience: version.audience,
    required: version.required,
    language: version.language,
    status: course.status,
    versionNumber: version.versionNumber,
    versionStatus: version.status,
    estimatedDurationMinutes: version.estimatedDurationMinutes,
    lessonCount: snapshot.lessons.filter((lesson) => lesson.courseVersionId === version.id).length,
    moduleCount: snapshot.modules.filter((module) => module.courseVersionId === version.id).length,
    updatedAt: course.updatedAt,
    cover: resolveOptionalMedia(version.coverMediaId, snapshot.media, version.coverObjectPosition),
  };
}

export function toLessonSummary(lesson: LessonRecord): LessonSummaryView {
  return {
    id: lesson.id,
    moduleId: lesson.moduleId,
    title: lesson.title,
    template: lesson.template,
    minutes: lesson.minutes,
    sortOrder: lesson.sortOrder,
    hasMedia: Boolean(lesson.mediaId),
    hasPractice: Boolean(lesson.content.practice),
    ...(lesson.content.meta?.contentId ? { contentId: lesson.content.meta.contentId } : {}),
  };
}

export function enrolmentProgress(
  snapshot: AcademyStoreSnapshot,
  enrolmentId: string,
  versionId: string
): CourseProgressView {
  const lessons = lessonsForVersion(snapshot, versionId).filter((lesson) => !isProgrammeTemplate(lesson.template));
  const rows = snapshot.progress.filter((row) => row.enrolmentId === enrolmentId);
  return calculateCourseProgress(lessons, rows);
}

export function toPlayerLesson(
  snapshot: AcademyStoreSnapshot,
  lesson: LessonRecord,
  enrolmentId: string
): PlayerLessonView {
  const version = snapshot.versions.find((item) => item.id === lesson.courseVersionId);
  const course = snapshot.courses.find((item) => item.id === version?.courseId);
  const courseModule = snapshot.modules.find((item) => item.id === lesson.moduleId);
  const all = lessonsForVersion(snapshot, lesson.courseVersionId);
  const ordered = isProgrammeTemplate(lesson.template) ? all : all.filter((item) => !isProgrammeTemplate(item.template));
  const number = ordered.findIndex((item) => item.id === lesson.id) + 1;
  const content = normaliseLessonContent(lesson.content);
  return {
    id: lesson.id,
    courseId: course?.id ?? "",
    courseTitle: version?.title ?? course?.title ?? "",
    moduleTitle: courseModule?.title ?? "",
    number,
    totalLessons: ordered.length,
    title: lesson.title,
    template: lesson.template,
    minutes: lesson.minutes,
    icon: lesson.icon,
    statement: content.statement,
    body: content.body,
    instructions: content.instructions,
    comparison: content.comparison,
    conversation: content.conversation,
    checklist: content.checklist,
    timeline: content.timeline,
    policy: content.policy,
    media: lessonMedia(resolveOptionalMedia(lesson.mediaId, snapshot.media, lesson.mediaObjectPosition), content),
    ...playerExtras(content),
    practice: toPlayerPractice(content.practice),
    progress: enrolmentProgress(snapshot, enrolmentId, lesson.courseVersionId),
  };
}

export function appendAudit(
  snapshot: AcademyStoreSnapshot,
  event: {
    actor: string;
    action: string;
    objectType: string;
    objectId: string;
    metadata?: Record<string, string | number | boolean | null>;
  }
) {
  snapshot.audit.unshift({
    id: `audit-${Date.now()}-${snapshot.audit.length + 1}`,
    actor: event.actor,
    action: event.action,
    objectType: event.objectType,
    objectId: event.objectId,
    metadata: event.metadata ?? {},
    createdAt: new Date().toISOString(),
  });
}
