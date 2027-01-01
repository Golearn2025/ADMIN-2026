import { LOCAL_LEARNER_KEY } from "../content/demo-course";
import type { PlayerCourseView, PracticeFeedbackView } from "../contracts";
import { evaluatePractice } from "../assessment";
import { createId, nowIso } from "../ids";
import { resolveOptionalMedia } from "../media";
import { getAcademyRepository } from "../repository";
import { AcademyServiceError, appendAudit, enrolmentProgress, lessonsForVersion, toPlayerLesson, workingVersion } from "./helpers";

function requireEnrolment(courseId: string) {
  const snapshot = getAcademyRepository().read();
  const course = snapshot.courses.find((item) => item.id === courseId);
  if (!course) throw new AcademyServiceError("Course not found.", 404);
  const version = workingVersion(snapshot, course);
  let enrolment = snapshot.enrolments.find(
    (item) => item.courseVersionId === version.id && item.learnerKey === LOCAL_LEARNER_KEY
  );
  if (!enrolment) {
    enrolment = {
      id: createId("enrolment"),
      organizationId: course.organizationId,
      courseId: course.id,
      courseVersionId: version.id,
      learnerKey: LOCAL_LEARNER_KEY,
      status: "active",
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    snapshot.enrolments.push(enrolment);
    getAcademyRepository().write(snapshot);
  }
  return { snapshot: getAcademyRepository().read(), course, version, enrolment };
}

export function getPlayerCourse(courseId: string): PlayerCourseView {
  const { snapshot, course, version, enrolment } = requireEnrolment(courseId);
  const modules = snapshot.modules
    .filter((item) => item.courseVersionId === version.id)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((module) => ({
      id: module.id,
      title: module.title,
      lessons: snapshot.lessons
        .filter((lesson) => lesson.moduleId === module.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((lesson) => {
          const row = snapshot.progress.find(
            (item) => item.enrolmentId === enrolment.id && item.lessonId === lesson.id
          );
          return {
            id: lesson.id,
            title: lesson.title,
            minutes: lesson.minutes,
            icon: lesson.icon,
            status: row?.status ?? "not_started",
          };
        }),
    }));
  return {
    courseId: course.id,
    title: version.title,
    description: version.description,
    cover: resolveOptionalMedia(version.coverMediaId, snapshot.media, version.coverObjectPosition),
    progress: enrolmentProgress(snapshot, enrolment.id, version.id),
    modules,
  };
}

export function getPlayerLesson(courseId: string, lessonId: string) {
  const { snapshot, version, enrolment } = requireEnrolment(courseId);
  const lesson = snapshot.lessons.find((item) => item.id === lessonId && item.courseVersionId === version.id);
  if (!lesson) throw new AcademyServiceError("Lesson not found.", 404);
  const existing = snapshot.progress.find((item) => item.enrolmentId === enrolment.id && item.lessonId === lesson.id);
  if (!existing) {
    snapshot.progress.push({
      id: createId("progress"),
      enrolmentId: enrolment.id,
      lessonId: lesson.id,
      status: "in_progress",
      selectedAnswerId: null,
      lastResultCorrect: null,
      updatedAt: nowIso(),
    });
    getAcademyRepository().write(snapshot);
  }
  return toPlayerLesson(getAcademyRepository().read(), lesson, enrolment.id);
}

export function submitPlayerAnswer(courseId: string, lessonId: string, answerId: unknown): PracticeFeedbackView {
  const { snapshot, version, enrolment } = requireEnrolment(courseId);
  const lesson = snapshot.lessons.find((item) => item.id === lessonId && item.courseVersionId === version.id);
  if (!lesson) throw new AcademyServiceError("Lesson not found.", 404);
  const selected = typeof answerId === "string" ? answerId : null;
  const feedback = evaluatePractice(lesson.content.practice, selected);
  if (!selected || feedback.title === "Choose a reply" || feedback.title === "Choose a listed reply") {
    throw new AcademyServiceError(feedback.body, 400);
  }
  const stamp = nowIso();
  let row = snapshot.progress.find((item) => item.enrolmentId === enrolment.id && item.lessonId === lesson.id);
  if (!row) {
    row = {
      id: createId("progress"),
      enrolmentId: enrolment.id,
      lessonId: lesson.id,
      status: "in_progress",
      selectedAnswerId: selected,
      lastResultCorrect: feedback.correct,
      updatedAt: stamp,
    };
    snapshot.progress.push(row);
  } else {
    row.selectedAnswerId = selected;
    row.lastResultCorrect = feedback.correct;
    row.status = "in_progress";
    row.updatedAt = stamp;
  }
  appendAudit(snapshot, {
    actor: LOCAL_LEARNER_KEY,
    action: "practice.submit",
    objectType: "lesson",
    objectId: lesson.id,
    metadata: { correct: feedback.correct },
  });
  getAcademyRepository().write(snapshot);
  return feedback;
}

export function completePlayerLesson(courseId: string, lessonId: string, checkedItemIds?: unknown) {
  const { snapshot, version, enrolment } = requireEnrolment(courseId);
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
  if (lesson.content.practice) {
    const row = snapshot.progress.find((item) => item.enrolmentId === enrolment.id && item.lessonId === lesson.id);
    if (!row?.selectedAnswerId) {
      throw new AcademyServiceError("Answer the practice question before completing this lesson.", 400);
    }
    if (row.lastResultCorrect !== true) {
      throw new AcademyServiceError("Choose the approved reply before completing this lesson.", 400);
    }
  }
  const existing = snapshot.progress.find((item) => item.enrolmentId === enrolment.id && item.lessonId === lesson.id);
  if (existing?.status === "completed") {
    return {
      progress: enrolmentProgress(snapshot, enrolment.id, version.id),
    };
  }
  const stamp = nowIso();
  let row = snapshot.progress.find((item) => item.enrolmentId === enrolment.id && item.lessonId === lesson.id);
  if (!row) {
    row = {
      id: createId("progress"),
      enrolmentId: enrolment.id,
      lessonId: lesson.id,
      status: "completed",
      selectedAnswerId: null,
      lastResultCorrect: null,
      completedAt: stamp,
      updatedAt: stamp,
    };
    snapshot.progress.push(row);
  } else {
    row.status = "completed";
    row.completedAt = stamp;
    row.updatedAt = stamp;
  }
  const lessons = lessonsForVersion(snapshot, version.id);
  const progress = enrolmentProgress(snapshot, enrolment.id, version.id);
  if (progress.completed === lessons.length) {
    enrolment.status = "completed";
    enrolment.completedAt = stamp;
    enrolment.updatedAt = stamp;
  }
  appendAudit(snapshot, {
    actor: LOCAL_LEARNER_KEY,
    action: "lesson.complete",
    objectType: "lesson",
    objectId: lesson.id,
  });
  getAcademyRepository().write(snapshot);
  return {
    progress: enrolmentProgress(getAcademyRepository().read(), enrolment.id, version.id),
  };
}
