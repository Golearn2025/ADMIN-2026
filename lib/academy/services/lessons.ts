import { afterLessonWrite, assertRevision, bankLinked, lessonRevision } from "./revision";
import type { LessonBuilderView, LessonWriteInput } from "../contracts";
import { nowIso } from "../ids";
import { resolveOptionalMedia, toMediaView } from "../media";
import { getAcademyRepository } from "../repository";
import { isMutableVersionStatus } from "../statuses";
import { LESSON_TEMPLATES } from "../templates";
import { normaliseLessonContent, validateLessonWrite } from "../validation/lesson";
import { AcademyServiceError, appendAudit, toLessonSummary } from "./helpers";

export function listLessons(query?: { q?: string; page?: number; pageSize?: number; all?: boolean }) {
  const snapshot = getAcademyRepository().read();
  const q = query?.q?.trim().toLowerCase() ?? "";
  const draftVersionIds = new Set(
    snapshot.courses.map((course) => course.currentDraftVersionId).filter((id): id is string => Boolean(id))
  );
  let rows = snapshot.lessons
    .filter((lesson) => draftVersionIds.size === 0 || draftVersionIds.has(lesson.courseVersionId))
    .map((lesson) => {
    const version = snapshot.versions.find((item) => item.id === lesson.courseVersionId);
    const course = snapshot.courses.find((item) => item.id === version?.courseId);
    return {
      ...toLessonSummary(lesson),
      courseId: course?.id ?? "",
      courseTitle: course?.title ?? "",
      versionStatus: version?.status ?? "draft",
    };
  });
  if (q) rows = rows.filter((row) => row.title.toLowerCase().includes(q) || row.courseTitle.toLowerCase().includes(q));
  const pageSize = query?.all ? Math.max(1, rows.length) : Math.min(50, Math.max(1, query?.pageSize ?? 20));
  const page = query?.all ? 1 : Math.max(1, query?.page ?? 1);
  const total = rows.length;
  const start = (page - 1) * pageSize;
  return { lessons: rows.slice(start, start + pageSize), total, page, pageSize };
}

export function getLessonBuilder(lessonId: string): LessonBuilderView {
  const snapshot = getAcademyRepository().read();
  const lesson = snapshot.lessons.find((item) => item.id === lessonId);
  if (!lesson) throw new AcademyServiceError("Lesson not found.", 404);
  const version = snapshot.versions.find((item) => item.id === lesson.courseVersionId);
  const course = snapshot.courses.find((item) => item.id === version?.courseId);
  if (!version || !course) throw new AcademyServiceError("Course version is missing.", 404);
  return {
    lesson: {
      ...toLessonSummary(lesson),
      icon: lesson.icon,
      mediaId: lesson.mediaId,
      media: resolveOptionalMedia(lesson.mediaId, snapshot.media, lesson.mediaObjectPosition),
      content: normaliseLessonContent(lesson.content),
      courseId: course.id,
      courseTitle: course.title,
      versionStatus: version.status,
      revision: lessonRevision(lesson),
      ...(bankLinked(snapshot, lesson) ? { bankLinked: true } : {}),
    },
    templates: LESSON_TEMPLATES.map((item) => ({
      id: item.id,
      number: item.number,
      title: item.title,
      implemented: item.implemented,
    })),
    mediaLibrary: snapshot.media
      .map((item) => toMediaView(item))
      .filter((item): item is NonNullable<typeof item> => Boolean(item)),
    canEdit: isMutableVersionStatus(version.status),
  };
}

export function updateLesson(lessonId: string, input: LessonWriteInput, actor: string) {
  const repo = getAcademyRepository();
  const snapshot = repo.read();
  const lesson = snapshot.lessons.find((item) => item.id === lessonId);
  if (!lesson) throw new AcademyServiceError("Lesson not found.", 404);
  const version = snapshot.versions.find((item) => item.id === lesson.courseVersionId);
  if (!version) throw new AcademyServiceError("Course version is missing.", 404);
  if (!isMutableVersionStatus(version.status)) {
    throw new AcademyServiceError("Published lessons cannot be edited in place.", 409);
  }
  assertRevision(input.expectedRevision, lessonRevision(lesson));
  const validated = validateLessonWrite(input, {
    title: lesson.title,
    template: lesson.template,
    minutes: lesson.minutes,
    icon: lesson.icon,
    mediaId: lesson.mediaId,
    content: normaliseLessonContent(lesson.content),
  });
  if (!validated.ok) throw new AcademyServiceError("Lesson details are incomplete.", 400, validated.errors);
  if (validated.value.mediaId && !snapshot.media.some((item) => item.id === validated.value.mediaId)) {
    throw new AcademyServiceError("Media reference was not found.", 400, [
      { field: "mediaId", message: "Choose an existing media reference or leave the lesson without media." },
    ]);
  }
  const stamp = nowIso();
  lesson.title = validated.value.title;
  lesson.template = validated.value.template;
  lesson.minutes = validated.value.minutes;
  lesson.icon = validated.value.icon;
  lesson.mediaId = validated.value.mediaId;
  lesson.content = validated.value.content;
  lesson.updatedAt = stamp;
  afterLessonWrite(snapshot, version.id, lesson.id);
  const course = snapshot.courses.find((item) => item.id === version.courseId);
  if (course) course.updatedAt = stamp;
  appendAudit(snapshot, { actor, action: "lesson.update", objectType: "lesson", objectId: lesson.id });
  repo.write(snapshot);
  return getLessonBuilder(lessonId);
}
