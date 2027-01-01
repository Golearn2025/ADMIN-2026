import type { PlayerCourseView, PracticeFeedbackView } from "../contracts";
import { evaluatePractice } from "../assessment";
import { resolveOptionalMedia } from "../media";
import { getAcademyRepository } from "../repository";
import { AcademyServiceError, lessonsForVersion, toPlayerLesson, workingVersion } from "./helpers";

function previewVersion(courseId: string) {
  const snapshot = getAcademyRepository().read();
  const course = snapshot.courses.find((item) => item.id === courseId);
  if (!course) throw new AcademyServiceError("Course not found.", 404);
  const version = course.currentPublishedVersionId
    ? snapshot.versions.find((item) => item.id === course.currentPublishedVersionId) ?? workingVersion(snapshot, course)
    : workingVersion(snapshot, course);
  return { snapshot, course, version };
}

export function getPreviewCourse(courseId: string): PlayerCourseView {
  const { snapshot, course, version } = previewVersion(courseId);
  const modules = snapshot.modules
    .filter((item) => item.courseVersionId === version.id)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((module) => ({
      id: module.id,
      title: module.title,
      lessons: snapshot.lessons
        .filter((lesson) => lesson.moduleId === module.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((lesson) => ({
          id: lesson.id,
          title: lesson.title,
          minutes: lesson.minutes,
          icon: lesson.icon,
          status: "not_started" as const,
        })),
    }));
  const total = lessonsForVersion(snapshot, version.id).length;
  return {
    courseId: course.id,
    title: version.title,
    description: version.description,
    cover: resolveOptionalMedia(version.coverMediaId, snapshot.media, version.coverObjectPosition),
    progress: { completed: 0, total, percent: 0, label: "Preview" },
    modules,
  };
}

export function getPreviewLesson(courseId: string, lessonId: string) {
  const { snapshot, version } = previewVersion(courseId);
  const lesson = snapshot.lessons.find((item) => item.id === lessonId && item.courseVersionId === version.id);
  if (!lesson) throw new AcademyServiceError("Lesson not found.", 404);
  return toPlayerLesson(snapshot, lesson, "preview");
}

export function evaluatePreviewAnswer(courseId: string, lessonId: string, answerId: unknown): PracticeFeedbackView {
  const { snapshot, version } = previewVersion(courseId);
  const lesson = snapshot.lessons.find((item) => item.id === lessonId && item.courseVersionId === version.id);
  if (!lesson) throw new AcademyServiceError("Lesson not found.", 404);
  const selected = typeof answerId === "string" ? answerId : null;
  const feedback = evaluatePractice(lesson.content.practice, selected);
  if (!selected || feedback.title === "Choose a reply" || feedback.title === "Choose a listed reply") {
    throw new AcademyServiceError(feedback.body, 400);
  }
  return feedback;
}

export function completePreviewLesson(courseId: string, lessonId: string, checkedItemIds?: unknown) {
  const { snapshot, version } = previewVersion(courseId);
  const lesson = snapshot.lessons.find((item) => item.id === lessonId && item.courseVersionId === version.id);
  if (!lesson) throw new AcademyServiceError("Lesson not found.", 404);
  const requiredChecks = (lesson.content.checklist?.items ?? []).filter((item) => item.required).map((item) => item.id);
  if (requiredChecks.length > 0) {
    const checked = Array.isArray(checkedItemIds)
      ? checkedItemIds.filter((item): item is string => typeof item === "string")
      : [];
    if (requiredChecks.some((id) => !checked.includes(id))) {
      throw new AcademyServiceError("Complete every required checklist item before continuing.", 400);
    }
  }
  return {
    preview: true,
    creditAwarded: false,
    progress: { completed: 0, total: lessonsForVersion(snapshot, version.id).length, percent: 0, label: "Preview" },
  };
}
