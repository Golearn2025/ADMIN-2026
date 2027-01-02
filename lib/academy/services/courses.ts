import { afterLessonWrite, assertRevision, courseRevision, moduleRevision } from "./revision";
import { duplicateContent } from "../programme/storage";
import { isProgrammeTemplate } from "../templates";
import type { CourseBuilderView, CourseWriteInput, LessonWriteInput, ModuleWriteInput } from "../contracts";
import { seedContentForTemplate } from "../content/lesson-seeds";
import type { CourseRecord, CourseVersionRecord, LessonRecord } from "../domain";
import { contentHashForVersion } from "../hash";
import { createId, nowIso } from "../ids";
import { PLACEHOLDER_MEDIA_ID, resolveOptionalMedia, toMediaView } from "../media";
import { getAcademyRepository } from "../repository";
import { isMutableVersionStatus } from "../statuses";
import { isImplementedLessonTemplate } from "../templates";
import { validateCourseWrite, validateModuleWrite, validateReorder } from "../validation/course";
import { emptyLessonContent, normaliseLessonContent, validateLessonWrite } from "../validation/lesson";
import { asTrimmedString } from "../validation/shared";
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

export function listCourses(query?: { q?: string; status?: string; page?: number; pageSize?: number; all?: boolean }) {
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
  const pageSize = query?.all ? Math.max(1, rows.length) : Math.min(50, Math.max(1, query?.pageSize ?? 20));
  const page = query?.all ? 1 : Math.max(1, query?.page ?? 1);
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
      revision: moduleRevision(module),
      lessons: snapshot.lessons
        .filter((lesson) => lesson.moduleId === module.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map(toLessonSummary),
    }));
  const cover = resolveOptionalMedia(version.coverMediaId, snapshot.media, version.coverObjectPosition);
  return {
    course: {
      ...listItem,
      description: version.description,
      coverMediaId: version.coverMediaId,
      cover,
      draftVersionId: course.currentDraftVersionId,
      publishedVersionId: course.currentPublishedVersionId,
      revision: courseRevision(version),
    },
    modules,
    versions: snapshot.versions
      .filter((item) => item.courseId === course.id)
      .sort((a, b) => b.versionNumber - a.versionNumber)
      .map((item) => ({
        id: item.id,
        versionNumber: item.versionNumber,
        status: item.status,
        title: item.title,
        contentHash: item.contentHash,
        publishedAt: item.publishedAt,
        lessonCount: snapshot.lessons.filter((lesson) => lesson.courseVersionId === item.id).length,
      })),
    mediaLibrary: snapshot.media.map((item) => toMediaView(item)).filter((item): item is NonNullable<typeof item> => Boolean(item)),
    canEdit: isMutableVersionStatus(version.status),
  };
}

function nextCourseCode(existing: CourseRecord[]): string {
  const used = new Set(existing.map((course) => course.code));
  let index = 1;
  for (const code of used) {
    const match = /^VL-AC-(\d+)$/.exec(code);
    if (match) index = Math.max(index, Number(match[1]) + 1);
  }
  let code = `VL-AC-${String(index).padStart(3, "0")}`;
  while (used.has(code)) {
    index += 1;
    code = `VL-AC-${String(index).padStart(3, "0")}`;
  }
  return code;
}

function cloneLessonContent(lesson: LessonRecord): LessonRecord["content"] {
  return normaliseLessonContent(JSON.parse(JSON.stringify(lesson.content)));
}

export function createCourse(input: CourseWriteInput, actor: string) {
  const repo = getAcademyRepository();
  const snapshot = repo.read();
  const validated = validateCourseWrite({
    title: input.title,
    description: input.description ?? "Local draft course.",
    category: input.category ?? "Foundation",
    audience: input.audience ?? "vl_chauffeur",
    estimatedDurationMinutes: input.estimatedDurationMinutes ?? 20,
    required: input.required ?? false,
    language: input.language ?? "en-GB",
    coverMediaId: input.coverMediaId ?? PLACEHOLDER_MEDIA_ID,
  });
  if (!validated.ok) throw new AcademyServiceError("Course details are incomplete.", 400, validated.errors);
  if (validated.value.coverMediaId && !snapshot.media.some((item) => item.id === validated.value.coverMediaId)) {
    throw new AcademyServiceError("Cover media reference was not found.", 400, [
      { field: "coverMediaId", message: "Choose an existing media reference." },
    ]);
  }
  const requestedCode = asTrimmedString(input.code);
  const code = requestedCode || nextCourseCode(snapshot.courses);
  if (snapshot.courses.some((course) => course.code === code)) {
    throw new AcademyServiceError("A course with this code already exists.", 409, [
      { field: "code", message: "Choose a unique course code." },
    ]);
  }
  const stamp = nowIso();
  const courseId = createId("course");
  const versionId = createId("version");
  const organizationId = snapshot.courses[0]?.organizationId ?? snapshot.media[0]?.organizationId ?? "local-dev-org";
  snapshot.courses.push({
    id: courseId,
    organizationId,
    code,
    title: validated.value.title,
    description: validated.value.description,
    coverMediaId: validated.value.coverMediaId,
    category: validated.value.category,
    audience: validated.value.audience,
    estimatedDurationMinutes: validated.value.estimatedDurationMinutes,
    required: validated.value.required,
    language: validated.value.language,
    status: "draft",
    currentDraftVersionId: versionId,
    currentPublishedVersionId: null,
    createdAt: stamp,
    updatedAt: stamp,
  });
  snapshot.versions.push({
    id: versionId,
    courseId,
    versionNumber: 1,
    status: "draft",
    title: validated.value.title,
    description: validated.value.description,
    coverMediaId: validated.value.coverMediaId,
    category: validated.value.category,
    audience: validated.value.audience,
    estimatedDurationMinutes: validated.value.estimatedDurationMinutes,
    required: validated.value.required,
    language: validated.value.language,
    contentHash: null,
    publishedAt: null,
    createdAt: stamp,
    updatedAt: stamp,
  });
  appendAudit(snapshot, { actor, action: "course.create", objectType: "course", objectId: courseId });
  repo.write(snapshot);
  return getCourseBuilder(courseId);
}

export function duplicateCourse(courseId: string, actor: string) {
  const repo = getAcademyRepository();
  const snapshot = repo.read();
  const course = snapshot.courses.find((item) => item.id === courseId);
  if (!course) throw new AcademyServiceError("Course not found.", 404);
  const version = workingVersion(snapshot, course);
  const stamp = nowIso();
  const nextCourseId = createId("course");
  const nextVersionId = createId("version");
  const title = `${version.title} copy`.slice(0, 120);
  snapshot.courses.push({
    ...course,
    id: nextCourseId,
    code: nextCourseCode(snapshot.courses),
    title,
    status: "draft",
    currentDraftVersionId: nextVersionId,
    currentPublishedVersionId: null,
    createdAt: stamp,
    updatedAt: stamp,
  });
  snapshot.versions.push({
    ...version,
    id: nextVersionId,
    courseId: nextCourseId,
    versionNumber: 1,
    status: "draft",
    title,
    contentHash: null,
    publishedAt: null,
    createdAt: stamp,
    updatedAt: stamp,
  });
  const moduleMap = new Map<string, string>();
  snapshot.modules
    .filter((item) => item.courseVersionId === version.id)
    .forEach((module) => {
      const nextId = createId("module");
      moduleMap.set(module.id, nextId);
      snapshot.modules.push({ ...module, id: nextId, courseVersionId: nextVersionId });
    });
  snapshot.lessons
    .filter((item) => item.courseVersionId === version.id)
    .forEach((lesson) => {
      snapshot.lessons.push({
        ...lesson,
        id: createId("lesson"),
        moduleId: moduleMap.get(lesson.moduleId) ?? lesson.moduleId,
        courseVersionId: nextVersionId,
        content: cloneLessonContent(lesson),
        createdAt: stamp,
        updatedAt: stamp,
      });
    });
  appendAudit(snapshot, {
    actor,
    action: "course.duplicate",
    objectType: "course",
    objectId: nextCourseId,
    metadata: { sourceCourseId: course.id },
  });
  repo.write(snapshot);
  return getCourseBuilder(nextCourseId);
}

export function updateCourse(courseId: string, input: CourseWriteInput, actor: string) {
  const repo = getAcademyRepository();
  const snapshot = repo.read();
  const course = snapshot.courses.find((item) => item.id === courseId);
  if (!course) throw new AcademyServiceError("Course not found.", 404);
  const version = workingVersion(snapshot, course);
  requireDraftVersion(version);
  assertRevision(input.expectedRevision, courseRevision(version));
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

export function updateModule(courseId: string, moduleId: string, input: ModuleWriteInput, actor: string) {
  const repo = getAcademyRepository();
  const snapshot = repo.read();
  const course = snapshot.courses.find((item) => item.id === courseId);
  if (!course) throw new AcademyServiceError("Course not found.", 404);
  const version = workingVersion(snapshot, course);
  requireDraftVersion(version);
  const courseModule = snapshot.modules.find((item) => item.id === moduleId && item.courseVersionId === version.id);
  if (!courseModule) throw new AcademyServiceError("Module not found.", 404);
  assertRevision(input.expectedRevision, moduleRevision(courseModule));
  const validated = validateModuleWrite({
    title: input.title ?? courseModule.title,
    summary: input.summary ?? courseModule.summary,
  });
  if (!validated.ok) throw new AcademyServiceError("Module details are incomplete.", 400, validated.errors);
  courseModule.title = validated.value.title;
  courseModule.summary = validated.value.summary;
  course.updatedAt = nowIso();
  appendAudit(snapshot, { actor, action: "module.update", objectType: "module", objectId: moduleId });
  repo.write(snapshot);
  return getCourseBuilder(courseId);
}

export function reorderModules(courseId: string, orderedIds: unknown, actor: string) {
  const repo = getAcademyRepository();
  const snapshot = repo.read();
  const course = snapshot.courses.find((item) => item.id === courseId);
  if (!course) throw new AcademyServiceError("Course not found.", 404);
  const version = workingVersion(snapshot, course);
  requireDraftVersion(version);
  const validated = validateReorder({ orderedIds });
  if (!validated.ok) throw new AcademyServiceError("Module order is invalid.", 400, validated.errors);
  const current = snapshot.modules.filter((item) => item.courseVersionId === version.id);
  if (validated.value.length !== current.length || validated.value.some((id) => !current.some((module) => module.id === id))) {
    throw new AcademyServiceError("Module order must include every module in the course.", 400);
  }
  validated.value.forEach((id, index) => {
    const courseModule = snapshot.modules.find((item) => item.id === id);
    if (courseModule) courseModule.sortOrder = index + 1;
  });
  course.updatedAt = nowIso();
  appendAudit(snapshot, { actor, action: "module.reorder", objectType: "course", objectId: course.id });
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
  const template = typeof input.template === "string" && isImplementedLessonTemplate(input.template) ? input.template : "text";
  const seeded = seedContentForTemplate(template);
  const seed = {
    title: typeof input.title === "string" && input.title.trim() ? input.title : "Untitled lesson",
    template,
    minutes: input.minutes ?? 2,
    icon: input.icon ?? "shield",
    mediaId: input.mediaId ?? null,
    statement: input.statement !== undefined ? input.statement : seeded.statement,
    body: input.body !== undefined ? input.body : seeded.body,
    instructions: input.instructions ?? seeded.instructions,
    comparison: input.comparison ?? seeded.comparison,
    practice: input.practice ?? seeded.practice,
    conversation: input.conversation ?? seeded.conversation,
    checklist: input.checklist ?? seeded.checklist,
    timeline: input.timeline ?? seeded.timeline,
    policy: input.policy ?? seeded.policy,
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
  afterLessonWrite(snapshot, version.id);
  appendAudit(snapshot, { actor, action: "lesson.create", objectType: "lesson", objectId: lessonId });
  repo.write(snapshot);
  return { course: getCourseBuilder(courseId), lessonId };
}

export function duplicateLesson(courseId: string, lessonId: string, actor: string) {
  const repo = getAcademyRepository();
  const snapshot = repo.read();
  const course = snapshot.courses.find((item) => item.id === courseId);
  if (!course) throw new AcademyServiceError("Course not found.", 404);
  const version = workingVersion(snapshot, course);
  requireDraftVersion(version);
  const lesson = snapshot.lessons.find((item) => item.id === lessonId && item.courseVersionId === version.id);
  if (!lesson) throw new AcademyServiceError("Lesson not found.", 404);
    if (isProgrammeTemplate(lesson.template)) throw new AcademyServiceError("A course can have only one of these lessons.", 409);
  const stamp = nowIso();
  const nextId = createId("lesson");
  const sortOrder =
    snapshot.lessons.filter((item) => item.moduleId === lesson.moduleId).reduce((max, item) => Math.max(max, item.sortOrder), 0) + 1;
  snapshot.lessons.push({
    ...lesson,
    id: nextId,
    title: `${lesson.title} copy`.slice(0, 120),
    sortOrder,
    content: duplicateContent(cloneLessonContent(lesson)),
    createdAt: stamp,
    updatedAt: stamp,
  });
  course.updatedAt = stamp;
  afterLessonWrite(snapshot, version.id);
  appendAudit(snapshot, { actor, action: "lesson.duplicate", objectType: "lesson", objectId: nextId });
  repo.write(snapshot);
  return { course: getCourseBuilder(courseId), lessonId: nextId };
}

export function removeDraftLesson(courseId: string, lessonId: string, actor: string) {
  const repo = getAcademyRepository();
  const snapshot = repo.read();
  const course = snapshot.courses.find((item) => item.id === courseId);
  if (!course) throw new AcademyServiceError("Course not found.", 404);
  const version = workingVersion(snapshot, course);
  requireDraftVersion(version);
  const lesson = snapshot.lessons.find((item) => item.id === lessonId && item.courseVersionId === version.id);
  if (!lesson) throw new AcademyServiceError("Lesson not found.", 404);
  snapshot.lessons = snapshot.lessons.filter((item) => item.id !== lessonId);
  snapshot.lessons
    .filter((item) => item.moduleId === lesson.moduleId)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .forEach((item, index) => {
      item.sortOrder = index + 1;
    });
  course.updatedAt = nowIso();
  appendAudit(snapshot, { actor, action: "lesson.remove_draft", objectType: "lesson", objectId: lessonId });
  repo.write(snapshot);
  return getCourseBuilder(courseId);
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
        content: cloneLessonContent(lesson),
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
