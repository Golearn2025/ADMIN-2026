import type { CourseBuilderView, CourseWriteInput, LessonWriteInput, ModuleWriteInput } from "../contracts";
import type { CourseVersionRecord } from "../domain";
import { contentHashForVersion } from "../hash";
import { createId, nowIso } from "../ids";
import { resolveOptionalMedia, toMediaView } from "../media";
import { getAcademyRepository } from "../repository";
import { isMutableVersionStatus } from "../statuses";
import { validateCourseWrite, validateModuleWrite, validateReorder } from "../validation/course";
import { emptyLessonContent, validateLessonWrite } from "../validation/lesson";
import {
  AcademyServiceError,
  appendAudit,
  lessonsForVersion,
  toCourseListItem,
  toLessonSummary,
  workingVersion,
} from "./helpers";

function requireDraftVersion(version: CourseVersionRecord) {
  if (!isMutableVersionStatus(version.status)) {
    throw new AcademyServiceError("Published course versions cannot be edited in place.", 409);
  }
}

export function listCourses(query?: { q?: string; status?: string; page?: number; pageSize?: number }) {
  const snapshot = getAcademyRepository().read();
  const q = query?.q?.trim().toLowerCase() ?? "";
  const status = query?.status?.trim() ?? "";
  let rows = snapshot.courses.map((course) => toCourseListItem(snapshot, course));
  if (q) {
    rows = rows.filter(
      (row) =>
        row.title.toLowerCase().includes(q) ||
        row.code.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q)
    );
  }
  if (status) rows = rows.filter((row) => row.status === status || row.versionStatus === status);
  const pageSize = Math.min(50, Math.max(1, query?.pageSize ?? 20));
  const page = Math.max(1, query?.page ?? 1);
  const total = rows.length;
  const start = (page - 1) * pageSize;
  return { courses: rows.slice(start, start + pageSize), total, page, pageSize };
}

export function getCourseBuilder(courseId: string): CourseBuilderView {
  const snapshot = getAcademyRepository().read();
  const course = snapshot.courses.find((item) => item.id === courseId);
  if (!course) throw new AcademyServiceError("Course not found.", 404);
  const version = workingVersion(snapshot, course);
  const listItem = toCourseListItem(snapshot, course);
  const modules = snapshot.modules
    .filter((item) => item.courseVersionId === version.id)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((module) => ({
      id: module.id,
      title: module.title,
      summary: module.summary,
      sortOrder: module.sortOrder,
      lessons: snapshot.lessons
        .filter((lesson) => lesson.moduleId === module.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map(toLessonSummary),
    }));
  const cover = resolveOptionalMedia(version.coverMediaId, snapshot.media);
  return {
    course: {
      ...listItem,
      description: version.description,
      coverMediaId: version.coverMediaId,
      cover,
      draftVersionId: course.currentDraftVersionId,
      publishedVersionId: course.currentPublishedVersionId,
    },
    modules,
    mediaLibrary: snapshot.media.map((item) => toMediaView(item)).filter((item): item is NonNullable<typeof item> => Boolean(item)),
    canEdit: isMutableVersionStatus(version.status),
  };
}

export function updateCourse(courseId: string, input: CourseWriteInput, actor: string) {
  const repo = getAcademyRepository();
  const snapshot = repo.read();
  const course = snapshot.courses.find((item) => item.id === courseId);
  if (!course) throw new AcademyServiceError("Course not found.", 404);
  const version = workingVersion(snapshot, course);
  requireDraftVersion(version);
  const validated = validateCourseWrite(input, {
    title: version.title,
    description: version.description,
    coverMediaId: version.coverMediaId,
    category: version.category,
    audience: version.audience,
    estimatedDurationMinutes: version.estimatedDurationMinutes,
    required: version.required,
    language: version.language,
  });
  if (!validated.ok) throw new AcademyServiceError("Course details are incomplete.", 400, validated.errors);
  if (validated.value.coverMediaId && !snapshot.media.some((item) => item.id === validated.value.coverMediaId)) {
    throw new AcademyServiceError("Cover media reference was not found.", 400, [
      { field: "coverMediaId", message: "Choose an existing media reference." },
    ]);
  }
  const stamp = nowIso();
  Object.assign(version, validated.value, { updatedAt: stamp });
  course.title = validated.value.title;
  course.description = validated.value.description;
  course.coverMediaId = validated.value.coverMediaId;
  course.category = validated.value.category;
  course.audience = validated.value.audience;
  course.estimatedDurationMinutes = validated.value.estimatedDurationMinutes;
  course.required = validated.value.required;
  course.language = validated.value.language;
  course.updatedAt = stamp;
  appendAudit(snapshot, {
    actor,
    action: "course.update",
    objectType: "course",
    objectId: course.id,
  });
  repo.write(snapshot);
  return getCourseBuilder(courseId);
}

export function addModule(courseId: string, input: ModuleWriteInput, actor: string) {
  const repo = getAcademyRepository();
  const snapshot = repo.read();
  const course = snapshot.courses.find((item) => item.id === courseId);
  if (!course) throw new AcademyServiceError("Course not found.", 404);
  const version = workingVersion(snapshot, course);
  requireDraftVersion(version);
  const validated = validateModuleWrite(input);
  if (!validated.ok) throw new AcademyServiceError("Module details are incomplete.", 400, validated.errors);
  const sortOrder =
    snapshot.modules.filter((item) => item.courseVersionId === version.id).reduce((max, item) => Math.max(max, item.sortOrder), 0) +
    1;
  snapshot.modules.push({
    id: createId("module"),
    courseVersionId: version.id,
    title: validated.value.title,
    summary: validated.value.summary,
    sortOrder,
  });
  course.updatedAt = nowIso();
  appendAudit(snapshot, { actor, action: "module.create", objectType: "course", objectId: course.id });
  repo.write(snapshot);
  return getCourseBuilder(courseId);
}

export function reorderLessons(courseId: string, moduleId: string, orderedIds: unknown, actor: string) {
  const repo = getAcademyRepository();
  const snapshot = repo.read();
  const course = snapshot.courses.find((item) => item.id === courseId);
  if (!course) throw new AcademyServiceError("Course not found.", 404);
  const version = workingVersion(snapshot, course);
  requireDraftVersion(version);
  const courseModule = snapshot.modules.find((item) => item.id === moduleId && item.courseVersionId === version.id);
  if (!courseModule) throw new AcademyServiceError("Module not found.", 404);
  const validated = validateReorder({ orderedIds });
  if (!validated.ok) throw new AcademyServiceError("Lesson order is invalid.", 400, validated.errors);
  const current = snapshot.lessons.filter((lesson) => lesson.moduleId === moduleId);
  if (validated.value.length !== current.length || validated.value.some((id) => !current.some((lesson) => lesson.id === id))) {
    throw new AcademyServiceError("Lesson order must include every lesson in the module.", 400);
  }
  validated.value.forEach((id, index) => {
    const lesson = snapshot.lessons.find((item) => item.id === id);
    if (lesson) lesson.sortOrder = index + 1;
  });
  course.updatedAt = nowIso();
  appendAudit(snapshot, { actor, action: "lesson.reorder", objectType: "module", objectId: moduleId });
  repo.write(snapshot);
  return getCourseBuilder(courseId);
}

export function addLesson(courseId: string, moduleId: string, input: LessonWriteInput, actor: string) {
  const repo = getAcademyRepository();
  const snapshot = repo.read();
  const course = snapshot.courses.find((item) => item.id === courseId);
  if (!course) throw new AcademyServiceError("Course not found.", 404);
  const version = workingVersion(snapshot, course);
  requireDraftVersion(version);
  const courseModule = snapshot.modules.find((item) => item.id === moduleId && item.courseVersionId === version.id);
  if (!courseModule) throw new AcademyServiceError("Module not found.", 404);
  const seed = {
    title: typeof input.title === "string" && input.title.trim() ? input.title : "Untitled lesson",
    template: typeof input.template === "string" ? input.template : "text",
    minutes: input.minutes ?? 2,
    icon: input.icon ?? "shield",
    mediaId: input.mediaId ?? null,
    statement: input.statement ?? "Add the lesson statement.",
    body: input.body ?? null,
    instructions: input.instructions ?? [],
    comparison:
      input.template === "do_dont"
        ? input.comparison ?? {
            doItems: [{ id: "do-1", title: "Do", body: "Describe the approved action." }],
            dontItems: [{ id: "dont-1", title: "Don't", body: "Describe the action to avoid." }],
          }
        : input.comparison ?? null,
    practice:
      input.template === "interactive_scenario" || input.template === "knowledge_check"
        ? input.practice ?? {
            id: "practice-1",
            label: "PRACTICE",
            heading: "What would you say?",
            quote: null,
            prompt: "Choose one reply.",
            answers: [
              { id: "answer-a", label: "Approved reply" },
              { id: "answer-b", label: "Reply to review" },
            ],
            correctAnswerId: "answer-a",
            feedbackCorrectTitle: "That is the approved reply",
            feedbackCorrectBody: "This follows the Vantage Lane standard.",
            feedbackReviewTitle: "Please review the professional reply",
            feedbackReviewBody: "Review the approved reply and continue.",
            approvedReply: "Approved reply",
          }
        : input.practice ?? null,
  };
  const validated = validateLessonWrite(seed);
  if (!validated.ok) throw new AcademyServiceError("Lesson details are incomplete.", 400, validated.errors);
  if (validated.value.mediaId && !snapshot.media.some((item) => item.id === validated.value.mediaId)) {
    throw new AcademyServiceError("Media reference was not found.", 400);
  }
  const sortOrder =
    snapshot.lessons.filter((lesson) => lesson.moduleId === moduleId).reduce((max, item) => Math.max(max, item.sortOrder), 0) + 1;
  const stamp = nowIso();
  const lessonId = createId("lesson");
  snapshot.lessons.push({
    id: lessonId,
    moduleId,
    courseVersionId: version.id,
    title: validated.value.title,
    template: validated.value.template,
    minutes: validated.value.minutes,
    icon: validated.value.icon,
    mediaId: validated.value.mediaId,
    sortOrder,
    content: validated.value.content ?? emptyLessonContent(),
    createdAt: stamp,
    updatedAt: stamp,
  });
  course.updatedAt = stamp;
  appendAudit(snapshot, { actor, action: "lesson.create", objectType: "lesson", objectId: lessonId });
  repo.write(snapshot);
  return { course: getCourseBuilder(courseId), lessonId };
}

export function createLocalPublishedSnapshot(courseId: string, actor: string) {
  const repo = getAcademyRepository();
  const snapshot = repo.read();
  const course = snapshot.courses.find((item) => item.id === courseId);
  if (!course) throw new AcademyServiceError("Course not found.", 404);
  const version = workingVersion(snapshot, course);
  requireDraftVersion(version);
  const lessons = lessonsForVersion(snapshot, version.id);
  if (lessons.length === 0) {
    throw new AcademyServiceError("Add at least one lesson before creating a local snapshot.", 400);
  }
  const stamp = nowIso();
  if (course.currentPublishedVersionId && course.currentPublishedVersionId !== version.id) {
    const previous = snapshot.versions.find((item) => item.id === course.currentPublishedVersionId);
    if (previous && previous.status === "published") previous.status = "superseded";
  }
  version.contentHash = contentHashForVersion(version, snapshot.modules, snapshot.lessons);
  version.status = "published";
  version.publishedAt = stamp;
  version.updatedAt = stamp;
  course.currentPublishedVersionId = version.id;
  course.status = "published";

  const nextVersion: CourseVersionRecord = {
    ...version,
    id: createId("version"),
    versionNumber: version.versionNumber + 1,
    status: "draft",
    contentHash: null,
    publishedAt: null,
    createdAt: stamp,
    updatedAt: stamp,
  };
  snapshot.versions.push(nextVersion);
  const moduleMap = new Map<string, string>();
  snapshot.modules
    .filter((item) => item.courseVersionId === version.id)
    .forEach((module) => {
      const nextId = createId("module");
      moduleMap.set(module.id, nextId);
      snapshot.modules.push({ ...module, id: nextId, courseVersionId: nextVersion.id });
    });
  snapshot.lessons
    .filter((item) => item.courseVersionId === version.id)
    .forEach((lesson) => {
      snapshot.lessons.push({
        ...lesson,
        id: createId("lesson"),
        moduleId: moduleMap.get(lesson.moduleId) ?? lesson.moduleId,
        courseVersionId: nextVersion.id,
        createdAt: stamp,
        updatedAt: stamp,
      });
    });
  course.currentDraftVersionId = nextVersion.id;
  course.updatedAt = stamp;
  appendAudit(snapshot, {
    actor,
    action: "course.local_snapshot",
    objectType: "course_version",
    objectId: version.id,
    metadata: { productionPublish: false, nextDraftVersion: nextVersion.versionNumber },
  });
  repo.write(snapshot);
  return getCourseBuilder(courseId);
}
