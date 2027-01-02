import { afterLessonWrite, assertRevision, bankLinked, courseRevision, lessonRevision, moduleRevision } from "./revision";
import { duplicateContent } from "../programme/storage";
import { isProgrammeTemplate } from "../templates";
import { evaluateLessonAnswer } from "../assessment";
import type { CourseBuilderView, CourseWriteInput, LessonBuilderView, LessonWriteInput, ModuleWriteInput, OverviewView, PlayerCourseView, PracticeFeedbackView } from "../contracts";
import { seedContentForTemplate } from "../content/lesson-seeds";
import type { AcademyStoreSnapshot, CourseRecord, CourseVersionRecord, EnrolmentRecord, LearnerRecord, LessonRecord } from "../domain";
import { contentHashForVersion } from "../hash";
import { createUuid, nowIso } from "../ids";
import { isUuid } from "../identity";
import { PLACEHOLDER_MEDIA_ID, resolveFraming, resolveOptionalMedia, toMediaView } from "../media";
import { academyCommandContext, getAcademyCommandRepository } from "../runtime";
import { recentAcademyActivity } from "./activity";
import { isAcademyHostedRepositoryEnabled } from "../gate";
import { createHostedDraftCourse } from "../repository/supabase-commands";
import { isMutableVersionStatus } from "../statuses";
import { isImplementedLessonTemplate, LESSON_TEMPLATES } from "../templates";
import { validateCourseWrite, validateModuleWrite, validateReorder } from "../validation/course";
import { emptyLessonContent, normaliseLessonContent, validateLessonWrite } from "../validation/lesson";
import { asTrimmedString } from "../validation/shared";

import {
  AcademyServiceError,
  appendAudit,
  enrolmentProgress,
  lessonsForVersion,
  toCourseListItem,
  toLessonSummary,
  toPlayerLesson,
  workingVersion,
} from "./helpers";

const LOCAL_ORG_FALLBACK_MEDIA = PLACEHOLDER_MEDIA_ID;

function requireDraftVersion(version: CourseVersionRecord) {
  if (!isMutableVersionStatus(version.status)) {
    throw new AcademyServiceError("Published course versions cannot be edited in place.", 409);
  }
}

function cloneLessonContent(lesson: LessonRecord): LessonRecord["content"] {
  return normaliseLessonContent(JSON.parse(JSON.stringify(lesson.content)));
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

function resolveCoverMediaId(snapshot: AcademyStoreSnapshot, requested: string | null): string | null {
  if (!requested || requested === LOCAL_ORG_FALLBACK_MEDIA) {
    return snapshot.media[0]?.id ?? null;
  }
  if (!snapshot.media.some((item) => item.id === requested)) {
    throw new AcademyServiceError("Cover media reference was not found.", 400, [
      { field: "coverMediaId", message: "Choose an existing media reference." },
    ]);
  }
  return requested;
}

function requireOwnedCourse(snapshot: AcademyStoreSnapshot, courseId: string, organizationId: string): CourseRecord {
  const course = snapshot.courses.find((item) => item.id === courseId && item.organizationId === organizationId);
  if (!course) throw new AcademyServiceError("Course not found.", 404);
  return course;
}

async function loadSnapshot(organizationId: string, actorUserId: string | null) {
  const repo = getAcademyCommandRepository();
  const ctx = academyCommandContext(organizationId, actorUserId);
  const snapshot = await repo.readSnapshot(ctx);
  return { repo, ctx, snapshot };
}

async function persistCatalog(
  organizationId: string,
  actorUserId: string | null,
  before: AcademyStoreSnapshot,
  after: AcademyStoreSnapshot
) {
  const repo = getAcademyCommandRepository();
  await repo.persistCatalog(academyCommandContext(organizationId, actorUserId), before, after);
}

function builderFromSnapshot(snapshot: AcademyStoreSnapshot, courseId: string): CourseBuilderView {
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
  return {
    course: {
      ...listItem,
      description: version.description,
      coverMediaId: version.coverMediaId,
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
    canEdit: isMutableVersionStatus(version.status) && course.status !== "archived",
  };
}

export async function dbGetAcademyOverview(organizationId: string, actorUserId: string | null): Promise<OverviewView> {
  const { snapshot } = await loadSnapshot(organizationId, actorUserId);
  const courses = snapshot.courses.map((course) => toCourseListItem(snapshot, course));
  return {
    localOnly: true,
    courseCount: courses.length,
    draftCount: courses.filter((course) => course.versionStatus === "draft").length,
    lessonCount: snapshot.lessons.filter((lesson) =>
      snapshot.courses.some((course) => (course.currentDraftVersionId ?? course.currentPublishedVersionId) === lesson.courseVersionId)
    ).length,
    enrolmentCount: snapshot.enrolments.length,
    learnerCount:
      (snapshot.learners ?? []).length +
      new Set(snapshot.enrolments.map((item) => item.driverId).filter((id): id is string => Boolean(id))).size,
    templateImplementedCount: LESSON_TEMPLATES.filter((item) => item.implemented).length,
    templateTotalCount: LESSON_TEMPLATES.length,
    courses,
    deferred: [],
    recentActivity: recentAcademyActivity(snapshot),
  };
}

export async function dbListCourses(
  organizationId: string,
  actorUserId: string | null,
  query?: { q?: string; status?: string; page?: number; pageSize?: number; all?: boolean }
) {
  const { snapshot } = await loadSnapshot(organizationId, actorUserId);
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

export async function dbGetCourseBuilder(organizationId: string, actorUserId: string | null, courseId: string) {
  const { snapshot } = await loadSnapshot(organizationId, actorUserId);
  requireOwnedCourse(snapshot, courseId, organizationId);
  return builderFromSnapshot(snapshot, courseId);
}

export async function dbCreateCourse(
  organizationId: string,
  actorUserId: string,
  input: CourseWriteInput
): Promise<CourseBuilderView> {
  const { snapshot } = await loadSnapshot(organizationId, actorUserId);
  const before = structuredClone(snapshot);
  const validated = validateCourseWrite({
    title: input.title,
    description: input.description ?? "Local draft course.",
    category: input.category ?? "Foundation",
    audience: input.audience ?? "vl_chauffeur",
    estimatedDurationMinutes: input.estimatedDurationMinutes ?? 20,
    required: input.required ?? false,
    language: input.language ?? "en-GB",
    coverMediaId: input.coverMediaId ?? (isAcademyHostedRepositoryEnabled() ? null : snapshot.media[0]?.id ?? null),
  });
  if (!validated.ok) throw new AcademyServiceError("Course details are incomplete.", 400, validated.errors);
  const coverMediaId =
    isAcademyHostedRepositoryEnabled() && !validated.value.coverMediaId
      ? null
      : resolveCoverMediaId(snapshot, validated.value.coverMediaId);
  if (isAcademyHostedRepositoryEnabled()) {
    const moduleTitle = asTrimmedString(input.moduleTitle) || "Module 1";
    if (moduleTitle.length < 2 || moduleTitle.length > 120) {
      throw new AcademyServiceError("Enter a module title between 2 and 120 characters.", 400, [
        { field: "moduleTitle", message: "Enter a module title between 2 and 120 characters." },
      ]);
    }
    const requestedHostedCode = asTrimmedString(input.code) || null;
    const courseId = await createHostedDraftCourse(academyCommandContext(organizationId, actorUserId), {
      idempotencyKey: `vl-admin-create-${createUuid()}`,
      code: requestedHostedCode,
      title: validated.value.title,
      description: validated.value.description,
      coverMediaId: coverMediaId && snapshot.media.some((item) => item.id === coverMediaId) ? coverMediaId : null,
      category: validated.value.category,
      audience: validated.value.audience,
      estimatedDurationMinutes: validated.value.estimatedDurationMinutes,
      required: validated.value.required,
      language: validated.value.language,
      moduleTitle,
    });
    return dbGetCourseBuilder(organizationId, actorUserId, courseId);
  }
  const requestedCode = asTrimmedString(input.code);
  const code = requestedCode || nextCourseCode(snapshot.courses);
  if (snapshot.courses.some((course) => course.code === code)) {
    throw new AcademyServiceError("A course with this code already exists.", 409, [
      { field: "code", message: "Choose a unique course code." },
    ]);
  }
  const stamp = nowIso();
  const courseId = createUuid();
  const versionId = createUuid();
  snapshot.courses.push({
    id: courseId,
    organizationId,
    code,
    title: validated.value.title,
    description: validated.value.description,
    coverMediaId,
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
    coverMediaId,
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
  appendAudit(snapshot, { actor: actorUserId, action: "course.create", objectType: "course", objectId: courseId });
  await persistCatalog(organizationId, actorUserId, before, snapshot);
  return dbGetCourseBuilder(organizationId, actorUserId, courseId);
}

async function mutateCourse(
  organizationId: string,
  actorUserId: string,
  courseId: string,
  mutator: (snapshot: AcademyStoreSnapshot, course: CourseRecord, version: CourseVersionRecord) => void
) {
  const { snapshot } = await loadSnapshot(organizationId, actorUserId);
  const before = structuredClone(snapshot);
  const course = requireOwnedCourse(snapshot, courseId, organizationId);
  const version = workingVersion(snapshot, course);
  if (course.status === "archived") throw new AcademyServiceError("Archived courses cannot be changed.", 409);
  mutator(snapshot, course, version);
  await persistCatalog(organizationId, actorUserId, before, snapshot);
  return dbGetCourseBuilder(organizationId, actorUserId, courseId);
}

export async function dbUpdateCourse(
  organizationId: string,
  actorUserId: string,
  courseId: string,
  input: CourseWriteInput
) {
  return mutateCourse(organizationId, actorUserId, courseId, (snapshot, course, version) => {
    requireDraftVersion(version);
    assertRevision(input.expectedRevision, courseRevision(version), isAcademyHostedRepositoryEnabled());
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
    // Hosted courses keep an explicit "no cover" choice.
    const coverMediaId =
      isAcademyHostedRepositoryEnabled() && !validated.value.coverMediaId
        ? null
        : resolveCoverMediaId(snapshot, validated.value.coverMediaId);
    const stamp = nowIso();
    const coverFraming = isAcademyHostedRepositoryEnabled()
      ? resolveFraming(input.coverObjectPosition, coverMediaId, version.coverMediaId, version.coverObjectPosition)
      : null;
    if (coverFraming || version.coverObjectPosition) version.coverObjectPosition = coverFraming;
    Object.assign(version, validated.value, { coverMediaId, updatedAt: stamp });
    Object.assign(course, {
      title: validated.value.title,
      description: validated.value.description,
      coverMediaId,
      category: validated.value.category,
      audience: validated.value.audience,
      estimatedDurationMinutes: validated.value.estimatedDurationMinutes,
      required: validated.value.required,
      language: validated.value.language,
      updatedAt: stamp,
    });
    appendAudit(snapshot, { actor: actorUserId, action: "course.update", objectType: "course", objectId: course.id });
  });
}

export async function dbDuplicateCourse(organizationId: string, actorUserId: string, courseId: string) {
  const { snapshot } = await loadSnapshot(organizationId, actorUserId);
  const before = structuredClone(snapshot);
  const course = requireOwnedCourse(snapshot, courseId, organizationId);
  const version = workingVersion(snapshot, course);
  const stamp = nowIso();
  const nextCourseId = createUuid();
  const nextVersionId = createUuid();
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
      const nextId = createUuid();
      moduleMap.set(module.id, nextId);
      snapshot.modules.push({ ...module, id: nextId, courseVersionId: nextVersionId });
    });
  snapshot.lessons
    .filter((item) => item.courseVersionId === version.id)
    .forEach((lesson) => {
      snapshot.lessons.push({
        ...lesson,
        id: createUuid(),
        moduleId: moduleMap.get(lesson.moduleId) ?? lesson.moduleId,
        courseVersionId: nextVersionId,
        content: cloneLessonContent(lesson),
        createdAt: stamp,
        updatedAt: stamp,
      });
    });
  appendAudit(snapshot, {
    actor: actorUserId,
    action: "course.duplicate",
    objectType: "course",
    objectId: nextCourseId,
    metadata: { sourceCourseId: course.id },
  });
  await persistCatalog(organizationId, actorUserId, before, snapshot);
  return dbGetCourseBuilder(organizationId, actorUserId, nextCourseId);
}

export async function dbAddModule(organizationId: string, actorUserId: string, courseId: string, input: ModuleWriteInput) {
  return mutateCourse(organizationId, actorUserId, courseId, (snapshot, course, version) => {
    requireDraftVersion(version);
    const validated = validateModuleWrite(input);
    if (!validated.ok) throw new AcademyServiceError("Module details are incomplete.", 400, validated.errors);
    const sortOrder =
      snapshot.modules.filter((item) => item.courseVersionId === version.id).reduce((max, item) => Math.max(max, item.sortOrder), 0) +
      1;
    snapshot.modules.push({
      id: createUuid(),
      courseVersionId: version.id,
      title: validated.value.title,
      summary: validated.value.summary,
      sortOrder,
    });
    course.updatedAt = nowIso();
    appendAudit(snapshot, { actor: actorUserId, action: "module.create", objectType: "course", objectId: course.id });
  });
}

export async function dbUpdateModule(
  organizationId: string,
  actorUserId: string,
  courseId: string,
  moduleId: string,
  input: ModuleWriteInput
) {
  return mutateCourse(organizationId, actorUserId, courseId, (snapshot, course, version) => {
    requireDraftVersion(version);
    const courseModule = snapshot.modules.find((item) => item.id === moduleId && item.courseVersionId === version.id);
    if (!courseModule) throw new AcademyServiceError("Module not found.", 404);
  assertRevision(input.expectedRevision, moduleRevision(courseModule), isAcademyHostedRepositoryEnabled());
  const validated = validateModuleWrite({
      title: input.title ?? courseModule.title,
      summary: input.summary ?? courseModule.summary,
    });
    if (!validated.ok) throw new AcademyServiceError("Module details are incomplete.", 400, validated.errors);
    courseModule.title = validated.value.title;
    courseModule.summary = validated.value.summary;
    course.updatedAt = nowIso();
    appendAudit(snapshot, { actor: actorUserId, action: "module.update", objectType: "module", objectId: moduleId });
  });
}

export async function dbReorderModules(organizationId: string, actorUserId: string, courseId: string, orderedIds: unknown) {
  return mutateCourse(organizationId, actorUserId, courseId, (snapshot, course, version) => {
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
    appendAudit(snapshot, { actor: actorUserId, action: "module.reorder", objectType: "course", objectId: course.id });
  });
}

export async function dbReorderLessons(
  organizationId: string,
  actorUserId: string,
  courseId: string,
  moduleId: string,
  orderedIds: unknown
) {
  return mutateCourse(organizationId, actorUserId, courseId, (snapshot, course, version) => {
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
    appendAudit(snapshot, { actor: actorUserId, action: "lesson.reorder", objectType: "module", objectId: moduleId });
  });
}

export async function dbAddLesson(
  organizationId: string,
  actorUserId: string,
  courseId: string,
  moduleId: string,
  input: LessonWriteInput
) {
  let lessonId = "";
  const course = await mutateCourse(organizationId, actorUserId, courseId, (snapshot, courseRecord, version) => {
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
    lessonId = createUuid();
    snapshot.lessons.push({
      id: lessonId,
      moduleId,
      courseVersionId: version.id,
      title: validated.value.title,
      template: validated.value.template,
      minutes: validated.value.minutes,
      icon: validated.value.icon,
      mediaId: validated.value.mediaId,
      ...(isAcademyHostedRepositoryEnabled() && resolveFraming(input.mediaObjectPosition, validated.value.mediaId, null)
        ? { mediaObjectPosition: resolveFraming(input.mediaObjectPosition, validated.value.mediaId, null) }
        : {}),
      sortOrder,
      content: validated.value.content ?? emptyLessonContent(),
      createdAt: stamp,
      updatedAt: stamp,
    });
    courseRecord.updatedAt = stamp;
    afterLessonWrite(snapshot, version.id);
  appendAudit(snapshot, { actor: actorUserId, action: "lesson.create", objectType: "lesson", objectId: lessonId });
  });
  return { course, lessonId };
}

export async function dbDuplicateLesson(organizationId: string, actorUserId: string, courseId: string, lessonId: string) {
  let nextId = "";
  const course = await mutateCourse(organizationId, actorUserId, courseId, (snapshot, courseRecord, version) => {
    requireDraftVersion(version);
    const lesson = snapshot.lessons.find((item) => item.id === lessonId && item.courseVersionId === version.id);
    if (!lesson) throw new AcademyServiceError("Lesson not found.", 404);
    if (isProgrammeTemplate(lesson.template)) throw new AcademyServiceError("A course can have only one of these lessons.", 409);
    const stamp = nowIso();
    nextId = createUuid();
    const sortOrder =
      snapshot.lessons.filter((item) => item.moduleId === lesson.moduleId).reduce((max, item) => Math.max(max, item.sortOrder), 0) +
      1;
    snapshot.lessons.push({
      ...lesson,
      id: nextId,
      title: `${lesson.title} copy`.slice(0, 120),
      sortOrder,
      content: duplicateContent(cloneLessonContent(lesson)),
      createdAt: stamp,
      updatedAt: stamp,
    });
    courseRecord.updatedAt = stamp;
    afterLessonWrite(snapshot, version.id);
  appendAudit(snapshot, { actor: actorUserId, action: "lesson.duplicate", objectType: "lesson", objectId: nextId });
  });
  return { course, lessonId: nextId };
}

export async function dbRemoveDraftLesson(organizationId: string, actorUserId: string, courseId: string, lessonId: string) {
  return mutateCourse(organizationId, actorUserId, courseId, (snapshot, course, version) => {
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
    appendAudit(snapshot, { actor: actorUserId, action: "lesson.remove_draft", objectType: "lesson", objectId: lessonId });
  });
}

export async function dbCreateLocalPublishedSnapshot(organizationId: string, actorUserId: string, courseId: string) {
  if (isAcademyHostedRepositoryEnabled()) throw new AcademyServiceError("Publishing is not available yet.", 403);
  return mutateCourse(organizationId, actorUserId, courseId, (snapshot, course, version) => {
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
      id: createUuid(),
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
        const nextId = createUuid();
        moduleMap.set(module.id, nextId);
        snapshot.modules.push({ ...module, id: nextId, courseVersionId: nextVersion.id });
      });
    snapshot.lessons
      .filter((item) => item.courseVersionId === version.id)
      .forEach((lesson) => {
        snapshot.lessons.push({
          ...lesson,
          id: createUuid(),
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
      actor: actorUserId,
      action: "course.local_snapshot",
      objectType: "course_version",
      objectId: version.id,
      metadata: { productionPublish: false, nextDraftVersion: nextVersion.versionNumber },
    });
  });
}

export async function dbListLessons(
  organizationId: string,
  actorUserId: string | null,
  query?: { q?: string; page?: number; pageSize?: number; all?: boolean }
) {
  const { snapshot } = await loadSnapshot(organizationId, actorUserId);
  const q = query?.q?.trim().toLowerCase() ?? "";
  const draftVersionIds = new Set(
    snapshot.courses.map((course) => course.currentDraftVersionId ?? course.currentPublishedVersionId).filter((id): id is string => Boolean(id))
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

export async function dbGetLessonBuilder(organizationId: string, actorUserId: string | null, lessonId: string): Promise<LessonBuilderView> {
  const { snapshot } = await loadSnapshot(organizationId, actorUserId);
  const lesson = snapshot.lessons.find((item) => item.id === lessonId);
  if (!lesson) throw new AcademyServiceError("Lesson not found.", 404);
  const version = snapshot.versions.find((item) => item.id === lesson.courseVersionId);
  const course = snapshot.courses.find((item) => item.id === version?.courseId);
  if (!version || !course || course.organizationId !== organizationId) {
    throw new AcademyServiceError("Course version is missing.", 404);
  }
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
    canEdit: isMutableVersionStatus(version.status) && course.status !== "archived",
  };
}

export async function dbUpdateLesson(
  organizationId: string,
  actorUserId: string,
  lessonId: string,
  input: LessonWriteInput
) {
  const { snapshot } = await loadSnapshot(organizationId, actorUserId);
  const before = structuredClone(snapshot);
  const lesson = snapshot.lessons.find((item) => item.id === lessonId);
  if (!lesson) throw new AcademyServiceError("Lesson not found.", 404);
  const version = snapshot.versions.find((item) => item.id === lesson.courseVersionId);
  if (!version) throw new AcademyServiceError("Course version is missing.", 404);
  if (requireOwnedCourse(snapshot, version.courseId, organizationId).status === "archived") throw new AcademyServiceError("Archived courses cannot be changed.", 409);
  if (!isMutableVersionStatus(version.status)) {
    throw new AcademyServiceError("Published lessons cannot be edited in place.", 409);
  }
  assertRevision(input.expectedRevision, lessonRevision(lesson), isAcademyHostedRepositoryEnabled());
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
  const mediaFraming = isAcademyHostedRepositoryEnabled()
    ? resolveFraming(input.mediaObjectPosition, validated.value.mediaId, lesson.mediaId, lesson.mediaObjectPosition)
    : null;
  if (mediaFraming || lesson.mediaObjectPosition) lesson.mediaObjectPosition = mediaFraming;
  lesson.mediaId = validated.value.mediaId;
  lesson.content = validated.value.content;
  lesson.updatedAt = stamp;
  afterLessonWrite(snapshot, version.id, lesson.id);
  const course = snapshot.courses.find((item) => item.id === version.courseId);
  if (course) course.updatedAt = stamp;
  appendAudit(snapshot, { actor: actorUserId, action: "lesson.update", objectType: "lesson", objectId: lesson.id });
  await persistCatalog(organizationId, actorUserId, before, snapshot);
  return dbGetLessonBuilder(organizationId, actorUserId, lessonId);
}

export type LearnerListItem = {
  id: string;
  kind: "driver" | "learner";
  displayName: string;
  status: string;
  linkedDriverId: string | null;
  linkedDriverName: string | null;
  openEnrolments: number;
  completedEnrolments: number;
};

export type LearnerDetailView = {
  id: string;
  kind: "driver" | "learner";
  displayName: string;
  status: string;
  linkedDriverId: string | null;
  linkedDriverName: string | null;
  historicalLearnerId: string | null;
  enrolments: Array<{
    id: string;
    courseId: string;
    courseTitle: string;
    courseVersionId: string;
    versionNumber: number;
    cycleNumber: number;
    status: string;
    completedAt: string | null;
    progressPercent: number;
    firstLessonId: string | null;
  }>;
};

function driverName(snapshot: AcademyStoreSnapshot, driverId: string | null): string | null {
  if (!driverId) return null;
  return snapshot.drivers?.find((item) => item.id === driverId)?.displayName ?? "VL driver";
}

function enrolmentSummaries(snapshot: AcademyStoreSnapshot, match: (enrolment: EnrolmentRecord) => boolean) {
  return snapshot.enrolments.filter(match).map((enrolment) => {
    const course = snapshot.courses.find((item) => item.id === enrolment.courseId);
    const version = snapshot.versions.find((item) => item.id === enrolment.courseVersionId);
    return {
      id: enrolment.id,
      courseId: enrolment.courseId,
      courseTitle: version?.title ?? course?.title ?? "Course",
      courseVersionId: enrolment.courseVersionId,
      versionNumber: version?.versionNumber ?? 1,
      cycleNumber: enrolment.cycleNumber ?? 1,
      status: enrolment.status,
      completedAt: enrolment.completedAt ?? null,
      progressPercent: enrolmentProgress(snapshot, enrolment.id, enrolment.courseVersionId).percent,
      firstLessonId:
        snapshot.lessons
          .filter((lesson) => lesson.courseVersionId === enrolment.courseVersionId)
          .sort((a, b) => a.sortOrder - b.sortOrder)[0]?.id ?? null,
    };
  });
}

export async function dbListLearners(
  organizationId: string,
  actorUserId: string | null,
  query?: { q?: string; kind?: string; status?: string; page?: number; pageSize?: number }
) {
  const { snapshot } = await loadSnapshot(organizationId, actorUserId);
  const q = query?.q?.trim().toLowerCase() ?? "";
  const kind = query?.kind?.trim() ?? "";
  const status = query?.status?.trim() ?? "";
  const learners: LearnerListItem[] = (snapshot.learners ?? []).map((learner) => ({
    id: learner.id,
    kind: "learner" as const,
    displayName: learner.displayName,
    status: learner.status,
    linkedDriverId: learner.linkedDriverId,
    linkedDriverName: driverName(snapshot, learner.linkedDriverId),
    openEnrolments: snapshot.enrolments.filter(
      (item) => item.learnerId === learner.id && (item.status === "invited" || item.status === "active")
    ).length,
    completedEnrolments: snapshot.enrolments.filter((item) => item.learnerId === learner.id && item.status === "completed").length,
  }));
  const enrolledDriverIds = new Set(
    snapshot.enrolments.map((item) => item.driverId).filter((id): id is string => Boolean(id))
  );
  const includeUnenrolledDrivers = kind === "driver";
  const drivers: LearnerListItem[] = (snapshot.drivers ?? [])
    .filter((driver) => includeUnenrolledDrivers || enrolledDriverIds.has(driver.id))
    .map((driver) => ({
      id: driver.id,
      kind: "driver" as const,
      displayName: driver.displayName,
      status: "active",
      linkedDriverId: driver.id,
      linkedDriverName: driver.displayName,
      openEnrolments: snapshot.enrolments.filter(
        (item) => item.driverId === driver.id && (item.status === "invited" || item.status === "active")
      ).length,
      completedEnrolments: snapshot.enrolments.filter((item) => item.driverId === driver.id && item.status === "completed")
        .length,
    }));
  let rows = [...drivers, ...learners];
  if (q) rows = rows.filter((row) => row.displayName.toLowerCase().includes(q));
  if (kind === "driver" || kind === "learner") rows = rows.filter((row) => row.kind === kind);
  if (status) rows = rows.filter((row) => row.status === status);
  const pageSize = Math.min(50, Math.max(1, query?.pageSize ?? 20));
  const page = Math.max(1, query?.page ?? 1);
  const total = rows.length;
  const start = (page - 1) * pageSize;
  return { learners: rows.slice(start, start + pageSize), total, page, pageSize };
}

export async function dbGetLearnerDetail(
  organizationId: string,
  actorUserId: string | null,
  identityId: string
): Promise<LearnerDetailView> {
  const { snapshot } = await loadSnapshot(organizationId, actorUserId);
  const learner = (snapshot.learners ?? []).find((item) => item.id === identityId);
  if (learner) {
    return {
      id: learner.id,
      kind: "learner",
      displayName: learner.displayName,
      status: learner.status,
      linkedDriverId: learner.linkedDriverId,
      linkedDriverName: driverName(snapshot, learner.linkedDriverId),
      historicalLearnerId: learner.id,
      enrolments: enrolmentSummaries(
        snapshot,
        (item) => item.learnerId === learner.id || (learner.linkedDriverId != null && item.driverId === learner.linkedDriverId)
      ),
    };
  }
  const driver = (snapshot.drivers ?? []).find((item) => item.id === identityId);
  if (!driver) throw new AcademyServiceError("Learner not found.", 404);
  const linked = (snapshot.learners ?? []).find((item) => item.linkedDriverId === driver.id);
  return {
    id: driver.id,
    kind: "driver",
    displayName: driver.displayName,
    status: "active",
    linkedDriverId: driver.id,
    linkedDriverName: driver.displayName,
    historicalLearnerId: linked?.id ?? null,
    enrolments: enrolmentSummaries(
      snapshot,
      (item) => item.driverId === driver.id || (linked != null && item.learnerId === linked.id)
    ),
  };
}

export async function dbCreateExternalLearner(
  organizationId: string,
  actorUserId: string,
  input: { displayName?: unknown; status?: unknown }
) {
  const displayName = typeof input.displayName === "string" ? input.displayName.trim() : "";
  if (displayName.length < 2) {
    throw new AcademyServiceError("Learner name is required.", 400, [
      { field: "displayName", message: "Enter a display name." },
    ]);
  }
  const status = input.status === "invited" || input.status === "withdrawn" ? input.status : "active";
  const learner: LearnerRecord = {
    id: createUuid(),
    organizationId,
    displayName,
    status,
    linkedDriverId: null,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  const repo = getAcademyCommandRepository();
  await repo.insertLearner(academyCommandContext(organizationId, actorUserId), learner, {
    action: "learner.create",
    objectType: "learner",
    objectId: learner.id,
  });
  return dbGetLearnerDetail(organizationId, actorUserId, learner.id);
}

export async function dbUpdateExternalLearner(
  organizationId: string,
  actorUserId: string,
  learnerId: string,
  input: { displayName?: unknown; status?: unknown }
) {
  const { snapshot } = await loadSnapshot(organizationId, actorUserId);
  const learner = (snapshot.learners ?? []).find((item) => item.id === learnerId);
  if (!learner) throw new AcademyServiceError("Learner not found.", 404);
  const displayName = typeof input.displayName === "string" ? input.displayName.trim() : undefined;
  const status =
    input.status === "invited" || input.status === "active" || input.status === "withdrawn" ? input.status : undefined;
  const repo = getAcademyCommandRepository();
  await repo.updateLearner(academyCommandContext(organizationId, actorUserId), learnerId, { displayName, status }, {
    action: "learner.update",
    objectType: "learner",
    objectId: learnerId,
  });
  return dbGetLearnerDetail(organizationId, actorUserId, learnerId);
}

export async function dbConvertLearnerToDriver(
  organizationId: string,
  actorUserId: string,
  learnerId: string,
  driverId: unknown
) {
  if (typeof driverId !== "string" || !isUuid(driverId)) {
    throw new AcademyServiceError("Conversion requires an existing driver identity.", 400);
  }
  const { snapshot } = await loadSnapshot(organizationId, actorUserId);
  if (!(snapshot.learners ?? []).some((item) => item.id === learnerId)) {
    throw new AcademyServiceError("Learner not found.", 404);
  }
  if (!(snapshot.drivers ?? []).some((item) => item.id === driverId)) {
    throw new AcademyServiceError("Driver not found.", 404);
  }
  try {
    await getAcademyCommandRepository().linkLearnerToDriver(
      academyCommandContext(organizationId, actorUserId),
      learnerId,
      driverId
    );
  } catch (error) {
    throw new AcademyServiceError(error instanceof Error ? error.message : "Conversion failed.", 409);
  }
  return dbGetLearnerDetail(organizationId, actorUserId, learnerId);
}

function currentPublishedVersion(snapshot: AcademyStoreSnapshot, course: CourseRecord): CourseVersionRecord {
  if (!course.currentPublishedVersionId) {
    throw new AcademyServiceError("Enrolment requires a published course version.", 409);
  }
  const version = snapshot.versions.find((item) => item.id === course.currentPublishedVersionId);
  if (!version || version.status !== "published") {
    throw new AcademyServiceError("Enrolment requires a published course version.", 409);
  }
  return version;
}

export async function dbEnrolIdentity(
  organizationId: string,
  actorUserId: string,
  input: { courseId?: unknown; driverId?: unknown; learnerId?: unknown }
) {
  const courseId = typeof input.courseId === "string" ? input.courseId : "";
  const driverId = typeof input.driverId === "string" ? input.driverId : null;
  const learnerId = typeof input.learnerId === "string" ? input.learnerId : null;
  if ((driverId && learnerId) || (!driverId && !learnerId)) {
    throw new AcademyServiceError("Enrolment must use either a driver or a learner identity.", 400);
  }
  const { snapshot } = await loadSnapshot(organizationId, actorUserId);
  const course = requireOwnedCourse(snapshot, courseId, organizationId);
  const version = currentPublishedVersion(snapshot, course);
  if (driverId && !(snapshot.drivers ?? []).some((item) => item.id === driverId)) {
    throw new AcademyServiceError("Driver not found.", 404);
  }
  if (learnerId) {
    const learner = (snapshot.learners ?? []).find((item) => item.id === learnerId);
    if (!learner) throw new AcademyServiceError("Learner not found.", 404);
    if (learner.linkedDriverId) {
      throw new AcademyServiceError("A converted learner must enrol through the linked driver.", 409);
    }
  }
  const enrolment: EnrolmentRecord = {
    id: createUuid(),
    organizationId,
    courseId: course.id,
    courseVersionId: version.id,
    learnerKey: driverId ?? learnerId ?? "",
    driverId,
    learnerId,
    cycleNumber: 1,
    status: "active",
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  try {
    await getAcademyCommandRepository().insertEnrolment(academyCommandContext(organizationId, actorUserId), enrolment, {
      action: "enrolment.create",
      objectType: "enrolment",
      objectId: enrolment.id,
    });
  } catch (error) {
    throw new AcademyServiceError(error instanceof Error ? error.message : "Enrolment failed.", 409);
  }
  return enrolment;
}

export async function dbStartRecertification(
  organizationId: string,
  actorUserId: string,
  input: { courseId?: unknown; driverId?: unknown; learnerId?: unknown }
) {
  const courseId = typeof input.courseId === "string" ? input.courseId : "";
  const driverId = typeof input.driverId === "string" ? input.driverId : null;
  const learnerId = typeof input.learnerId === "string" ? input.learnerId : null;
  if ((driverId && learnerId) || (!driverId && !learnerId)) {
    throw new AcademyServiceError("Recertification must use either a driver or a learner identity.", 400);
  }
  const { snapshot } = await loadSnapshot(organizationId, actorUserId);
  const course = requireOwnedCourse(snapshot, courseId, organizationId);
  const version = currentPublishedVersion(snapshot, course);
  const linkedLearner = driverId
    ? (snapshot.learners ?? []).find((item) => item.linkedDriverId === driverId)
    : undefined;
  const previous = snapshot.enrolments
    .filter(
      (item) =>
        item.courseId === course.id &&
        ((driverId && item.driverId === driverId) ||
          (learnerId && item.learnerId === learnerId) ||
          (linkedLearner != null && item.learnerId === linkedLearner.id))
    )
    .sort((a, b) => (b.cycleNumber ?? 1) - (a.cycleNumber ?? 1))[0];
  if (!previous) throw new AcademyServiceError("Recertification requires a previous enrolment.", 409);
  if (previous.status === "invited" || previous.status === "active") {
    throw new AcademyServiceError("Finish or close the current enrolment before recertification.", 409);
  }
  if (learnerId) {
    const learner = (snapshot.learners ?? []).find((item) => item.id === learnerId);
    if (learner?.linkedDriverId) {
      throw new AcademyServiceError("A converted learner must recertify through the linked driver.", 409);
    }
  }
  const enrolment: EnrolmentRecord = {
    id: createUuid(),
    organizationId,
    courseId: course.id,
    courseVersionId: version.id,
    learnerKey: driverId ?? learnerId ?? "",
    driverId,
    learnerId,
    cycleNumber: (previous.cycleNumber ?? 1) + 1,
    status: "active",
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  try {
    await getAcademyCommandRepository().insertEnrolment(academyCommandContext(organizationId, actorUserId), enrolment, {
      action: "enrolment.recertify",
      objectType: "enrolment",
      objectId: enrolment.id,
      metadata: { previousEnrolmentId: previous.id, cycleNumber: enrolment.cycleNumber ?? 2 },
    });
  } catch (error) {
    throw new AcademyServiceError(error instanceof Error ? error.message : "Recertification failed.", 409);
  }
  return enrolment;
}

function previewVersion(snapshot: AcademyStoreSnapshot, course: CourseRecord): CourseVersionRecord {
  // Studio previews the version being edited.
  if (isAcademyHostedRepositoryEnabled()) return workingVersion(snapshot, course);
  if (course.currentPublishedVersionId) {
    const published = snapshot.versions.find((item) => item.id === course.currentPublishedVersionId);
    if (published) return published;
  }
  return workingVersion(snapshot, course);
}

export async function dbGetPreviewCourse(
  organizationId: string,
  actorUserId: string | null,
  courseId: string
): Promise<PlayerCourseView> {
  const { snapshot } = await loadSnapshot(organizationId, actorUserId);
  const course = requireOwnedCourse(snapshot, courseId, organizationId);
  const version = previewVersion(snapshot, course);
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
  return {
    courseId: course.id,
    title: version.title,
    description: version.description,
    cover: resolveOptionalMedia(version.coverMediaId, snapshot.media, version.coverObjectPosition),
    progress: { completed: 0, total: lessonsForVersion(snapshot, version.id).length, percent: 0, label: "Preview" },
    modules,
  };
}

export async function dbGetPreviewLesson(
  organizationId: string,
  actorUserId: string | null,
  courseId: string,
  lessonId: string
) {
  const { snapshot } = await loadSnapshot(organizationId, actorUserId);
  const course = requireOwnedCourse(snapshot, courseId, organizationId);
  const version = previewVersion(snapshot, course);
  const lesson = snapshot.lessons.find((item) => item.id === lessonId && item.courseVersionId === version.id);
  if (!lesson) throw new AcademyServiceError("Lesson not found.", 404);
  return toPlayerLesson(snapshot, lesson, "preview");
}

export async function dbEvaluatePreviewAnswerForCourse(
  organizationId: string,
  actorUserId: string | null,
  courseId: string,
  lessonId: string,
  answerId: unknown
): Promise<PracticeFeedbackView> {
  const { snapshot } = await loadSnapshot(organizationId, actorUserId);
  const course = requireOwnedCourse(snapshot, courseId, organizationId);
  const version = previewVersion(snapshot, course);
  const lesson = snapshot.lessons.find((item) => item.id === lessonId && item.courseVersionId === version.id);
  if (!lesson) throw new AcademyServiceError("Lesson not found.", 404);
  return dbEvaluatePreviewAnswer(lesson, answerId);
}

export function dbEvaluatePreviewAnswer(lesson: LessonRecord, answerId: unknown): PracticeFeedbackView {
  const selected = typeof answerId === "string" ? answerId : null;
  const feedback = evaluateLessonAnswer(lesson.content, selected);
  if (!selected || feedback.title === "Choose a reply" || feedback.title === "Choose a listed reply") {
    throw new AcademyServiceError(feedback.body, 400);
  }
  return feedback;
}

export function simulationLearnerId(): string {
  return process.env.ACADEMY_SIMULATION_LEARNER_ID ?? "ffffffff-ffff-4fff-8fff-fffffffffff2";
}

export async function dbSimulateProgress(
  organizationId: string,
  actorUserId: string,
  input: {
    enrolmentId: string;
    lessonId: string;
    action: "open" | "answer" | "complete";
    answerId?: unknown;
    checkedItemIds?: unknown;
  }
) {
  const { snapshot, repo, ctx } = await loadSnapshot(organizationId, actorUserId);
  const enrolment = snapshot.enrolments.find((item) => item.id === input.enrolmentId);
  if (!enrolment) throw new AcademyServiceError("Enrolment not found.", 404);
  const designated = simulationLearnerId();
  if (enrolment.learnerId !== designated && enrolment.driverId !== designated) {
    throw new AcademyServiceError("Learning simulation is limited to the designated synthetic learner.", 403);
  }
  if (enrolment.status === "completed" || enrolment.status === "withdrawn" || enrolment.status === "expired") {
    throw new AcademyServiceError("Closed enrolments keep frozen progress.", 409);
  }
  const lesson = snapshot.lessons.find((item) => item.id === input.lessonId && item.courseVersionId === enrolment.courseVersionId);
  if (!lesson) throw new AcademyServiceError("Lesson not found.", 404);
  const existing = snapshot.progress.find((item) => item.enrolmentId === enrolment.id && item.lessonId === lesson.id);
  const stamp = nowIso();
  if (input.action === "answer") {
    const feedback = dbEvaluatePreviewAnswer(lesson, input.answerId);
    await repo.upsertLessonProgress(
      ctx,
      {
        id: existing?.id ?? createUuid(),
        enrolmentId: enrolment.id,
        lessonId: lesson.id,
        status: "in_progress",
        selectedAnswerId: typeof input.answerId === "string" ? input.answerId : null,
        lastResultCorrect: feedback.correct,
        updatedAt: stamp,
      },
      enrolment.courseVersionId,
      { action: "practice.submit", objectType: "lesson", objectId: lesson.id, metadata: { correct: feedback.correct } }
    );
    return feedback;
  }
  if (input.action === "complete") {
    const requiredChecks = (lesson.content.checklist?.items ?? []).filter((item) => item.required).map((item) => item.id);
    if (requiredChecks.length > 0) {
      const checked = Array.isArray(input.checkedItemIds)
        ? input.checkedItemIds.filter((item): item is string => typeof item === "string")
        : [];
      if (requiredChecks.some((id) => !checked.includes(id))) {
        throw new AcademyServiceError("Complete every required checklist item before continuing.", 400);
      }
    }
    if (lesson.content.practice) {
      if (!existing?.selectedAnswerId) {
        throw new AcademyServiceError("Answer the practice question before completing this lesson.", 400);
      }
      if (existing.lastResultCorrect !== true) {
        throw new AcademyServiceError("Choose the approved reply before completing this lesson.", 400);
      }
    }
    await repo.withTransaction(async (tx) => {
      await tx.upsertLessonProgress(
        ctx,
        {
          id: existing?.id ?? createUuid(),
          enrolmentId: enrolment.id,
          lessonId: lesson.id,
          status: "completed",
          selectedAnswerId: existing?.selectedAnswerId ?? null,
          lastResultCorrect: existing?.lastResultCorrect ?? null,
          completedAt: stamp,
          updatedAt: stamp,
        },
        enrolment.courseVersionId,
        { action: "lesson.complete", objectType: "lesson", objectId: lesson.id }
      );
      const refreshed = await tx.readSnapshot(ctx);
      const lessons = lessonsForVersion(refreshed, enrolment.courseVersionId);
      const progress = enrolmentProgress(refreshed, enrolment.id, enrolment.courseVersionId);
      if (progress.completed === lessons.length) {
        await tx.updateEnrolmentStatus(ctx, enrolment.id, "completed", stamp, {
          action: "enrolment.complete",
          objectType: "enrolment",
          objectId: enrolment.id,
        });
      }
    });
    return { progress: enrolmentProgress(await repo.readSnapshot(ctx), enrolment.id, enrolment.courseVersionId) };
  }
  await repo.upsertLessonProgress(
    ctx,
    {
      id: existing?.id ?? createUuid(),
      enrolmentId: enrolment.id,
      lessonId: lesson.id,
      status: existing?.status ?? "in_progress",
      selectedAnswerId: existing?.selectedAnswerId ?? null,
      lastResultCorrect: existing?.lastResultCorrect ?? null,
      updatedAt: stamp,
    },
    enrolment.courseVersionId,
    { action: "lesson.open", objectType: "lesson", objectId: lesson.id }
  );
  return toPlayerLesson(await repo.readSnapshot(ctx), lesson, enrolment.id);
}

