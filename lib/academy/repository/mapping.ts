import type {
  AcademyStoreSnapshot,
  AuditEventRecord,
  CourseRecord,
  CourseVersionRecord,
  EnrolmentRecord,
  LessonProgressRecord,
  LessonRecord,
  MediaReference,
  ModuleRecord,
} from "../domain";
import type { AcademyDbRow } from "./types";
import { collapseQuestions, expandQuestions } from "../programme/bank";
import { normaliseLessonContent } from "../validation/lesson";
import { objectPositionFromFocal, storedMediaUrl } from "../media-library/framing";

function framing(x: unknown, y: unknown) {
  return typeof x === "number" && typeof y === "number" ? objectPositionFromFocal({ x, y }) : null;
}

function text(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value;
  if (value instanceof Date) return value.toISOString();
  return fallback;
}

function nullableText(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (value instanceof Date) return value.toISOString();
  return null;
}

function num(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return fallback;
}

function bool(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

export function snapshotFromRows(rows: {
  media: AcademyDbRow[];
  courses: AcademyDbRow[];
  versions: AcademyDbRow[];
  modules: AcademyDbRow[];
  lessons: AcademyDbRow[];
  learners?: AcademyDbRow[];
  drivers?: AcademyDbRow[];
  enrolments: AcademyDbRow[];
  progress: AcademyDbRow[];
  audit: AcademyDbRow[];
}): AcademyStoreSnapshot {
  const versions: CourseVersionRecord[] = rows.versions.map((row) => ({
    id: text(row.id),
    courseId: text(row.course_id),
    versionNumber: num(row.version_number, 1),
    status: text(row.status, "draft") as CourseVersionRecord["status"],
    title: text(row.title),
    description: text(row.description),
    coverMediaId: nullableText(row.cover_media_id),
    ...(framing(row.cover_focal_x, row.cover_focal_y) ? { coverObjectPosition: framing(row.cover_focal_x, row.cover_focal_y) } : {}),
    category: text(row.category),
    audience: text(row.audience, "vl_chauffeur") as CourseVersionRecord["audience"],
    estimatedDurationMinutes: num(row.estimated_duration_minutes, 1),
    required: bool(row.required),
    language: text(row.language, "en-GB") as CourseVersionRecord["language"],
    contentHash: nullableText(row.content_hash),
    publishedAt: nullableText(row.published_at),
    createdAt: text(row.created_at),
    updatedAt: text(row.updated_at),
  }));

  const courses: CourseRecord[] = rows.courses.map((row) => {
    const draft = versions.find((item) => item.id === text(row.current_draft_version_id));
    const published = versions.find((item) => item.id === text(row.current_published_version_id));
    const working = draft ?? published;
    return {
      id: text(row.id),
      organizationId: text(row.organization_id),
      code: text(row.code),
      title: working?.title ?? text(row.code),
      description: working?.description ?? "",
      coverMediaId: working?.coverMediaId ?? null,
      category: working?.category ?? "",
      audience: working?.audience ?? "vl_chauffeur",
      estimatedDurationMinutes: working?.estimatedDurationMinutes ?? 1,
      required: working?.required ?? false,
      language: working?.language ?? "en-GB",
      status: text(row.status, "draft") as CourseRecord["status"],
      currentDraftVersionId: nullableText(row.current_draft_version_id),
      currentPublishedVersionId: nullableText(row.current_published_version_id),
      createdAt: text(row.created_at),
      updatedAt: text(row.updated_at),
    };
  });

  return {
    media: rows.media.map(
      (row): MediaReference => ({
        id: text(row.id),
        organizationId: text(row.organization_id),
        key: text(row.storage_key),
        kind: text(row.kind, "image") as MediaReference["kind"],
        alt: text(row.alt),
        ...(text(row.display_key)
          ? {
              localPublicPath: storedMediaUrl(text(row.id), "display"),
              webpPublicPath: null,
              objectPosition: framing(row.focal_x, row.focal_y) ?? undefined,
            }
          : {
              localPublicPath: text(row.storage_key).includes("welcome") ? "/academy/photos/01-welcome.jpg" : null,
              webpPublicPath: text(row.storage_key).includes("welcome") ? "/academy/photos/01-welcome.webp" : null,
            }),
        replaceable: true,
        createdAt: text(row.created_at),
        updatedAt: text(row.updated_at),
      })
    ),
    courses,
    versions,
    modules: rows.modules.map(
      (row): ModuleRecord => ({
        id: text(row.id),
        courseVersionId: text(row.course_version_id),
        title: text(row.title),
        summary: text(row.summary),
        sortOrder: num(row.sort_order, 1),
      })
    ),
    lessons: expandQuestions(rows.lessons.map(
      (row): LessonRecord => ({
        id: text(row.id),
        moduleId: text(row.module_id),
        courseVersionId: text(row.course_version_id),
        title: text(row.title),
        minutes: num(row.minutes, 1),
        icon: text(row.icon, "shield"),
        mediaId: nullableText(row.media_id),
        ...(framing(row.media_focal_x, row.media_focal_y) ? { mediaObjectPosition: framing(row.media_focal_x, row.media_focal_y) } : {}),
        sortOrder: num(row.sort_order, 1),
        template: text(row.template, "text") as LessonRecord["template"],
        content: normaliseLessonContent(row.content && typeof row.content === "object" ? (row.content as Partial<LessonRecord["content"]>) : null),
        createdAt: text(row.created_at),
        updatedAt: text(row.updated_at),
      })
    )),
    learners: (rows.learners ?? []).map((row) => ({
      id: text(row.id),
      organizationId: text(row.organization_id),
      displayName: text(row.display_name, "Academy learner"),
      status: text(row.status, "active") as "invited" | "active" | "withdrawn",
      linkedDriverId: nullableText(row.linked_driver_id),
      ...("auth_user_id" in row ? { hasLogin: Boolean(row.auth_user_id) } : {}),
      createdAt: text(row.created_at),
      updatedAt: text(row.updated_at),
    })),
    drivers: (rows.drivers ?? []).map((row) => {
      const first = nullableText(row.first_name);
      const last = nullableText(row.last_name);
      const named = nullableText(row.name);
      const displayName = [first, last].filter(Boolean).join(" ") || named || "VL driver";
      return {
        id: text(row.id),
        organizationId: text(row.organization_id),
        displayName,
        ...(typeof row.status === "string" ? { status: row.status } : {}),
        ...("auth_user_id" in row ? { hasLogin: Boolean(row.auth_user_id) } : {}),
      };
    }),
    enrolments: rows.enrolments.map((row): EnrolmentRecord => {
      const driverId = nullableText(row.driver_id);
      const learnerId = nullableText(row.learner_id);
      return {
        id: text(row.id),
        organizationId: text(row.organization_id),
        courseId: text(row.course_id),
        courseVersionId: text(row.course_version_id),
        learnerKey: driverId ?? learnerId ?? "",
        driverId,
        learnerId,
        cycleNumber: num(row.cycle_number, 1),
        status: text(row.status, "active") as EnrolmentRecord["status"],
        completedAt: nullableText(row.completed_at),
        createdAt: text(row.created_at),
        updatedAt: text(row.updated_at),
      };
    }),
    progress: rows.progress.map(
      (row): LessonProgressRecord => ({
        id: text(row.id),
        enrolmentId: text(row.enrolment_id),
        lessonId: text(row.lesson_id),
        status: text(row.status, "not_started") as LessonProgressRecord["status"],
        selectedAnswerId: nullableText(row.selected_answer_id),
        lastResultCorrect: typeof row.last_result_correct === "boolean" ? row.last_result_correct : null,
        ...(row.answers && typeof row.answers === "object" ? { answers: row.answers as Record<string, string> } : {}),
        completedAt: nullableText(row.completed_at),
        updatedAt: text(row.updated_at),
      })
    ),
    assessments: [],
    certificates: [],
    audit: rows.audit.map(
      (row): AuditEventRecord => ({
        id: text(row.id),
        actor: text(row.actor_user_id) || text((row.metadata as { actor?: string } | undefined)?.actor, "system"),
        action: text(row.action),
        objectType: text(row.object_type),
        objectId: text(row.object_id),
        metadata: (row.metadata as AuditEventRecord["metadata"]) ?? {},
        createdAt: text(row.created_at),
      })
    ),
  };
}

export function rowsFromSnapshot(snapshot: AcademyStoreSnapshot) {
  return {
    academy_media: snapshot.media.map((row) => ({
      id: row.id,
      organization_id: row.organizationId,
      storage_key: row.key,
      kind: row.kind,
      alt: row.alt,
      created_at: row.createdAt,
      updated_at: row.updatedAt,
    })),
    academy_courses: snapshot.courses.map((row) => ({
      id: row.id,
      organization_id: row.organizationId,
      code: row.code,
      status: row.status,
      current_draft_version_id: row.currentDraftVersionId,
      current_published_version_id: row.currentPublishedVersionId,
      created_at: row.createdAt,
      updated_at: row.updatedAt,
    })),
    academy_course_versions: snapshot.versions.map((row) => ({
      id: row.id,
      organization_id: snapshot.courses.find((course) => course.id === row.courseId)?.organizationId ?? "",
      course_id: row.courseId,
      version_number: row.versionNumber,
      status: row.status,
      title: row.title,
      description: row.description,
      cover_media_id: row.coverMediaId,
      category: row.category,
      audience: row.audience,
      estimated_duration_minutes: row.estimatedDurationMinutes,
      required: row.required,
      language: row.language,
      content_hash: row.contentHash,
      published_at: row.publishedAt,
      created_at: row.createdAt,
      updated_at: row.updatedAt,
    })),
    academy_modules: snapshot.modules.map((row) => ({
      id: row.id,
      organization_id:
        snapshot.courses.find(
          (course) => course.id === snapshot.versions.find((version) => version.id === row.courseVersionId)?.courseId
        )?.organizationId ?? "",
      course_version_id: row.courseVersionId,
      title: row.title,
      summary: row.summary,
      sort_order: row.sortOrder,
    })),
    academy_lessons: collapseQuestions(snapshot.lessons).map((row) => ({
      id: row.id,
      organization_id:
        snapshot.courses.find(
          (course) => course.id === snapshot.versions.find((version) => version.id === row.courseVersionId)?.courseId
        )?.organizationId ?? "",
      module_id: row.moduleId,
      course_version_id: row.courseVersionId,
      title: row.title,
      template: row.template,
      minutes: row.minutes,
      icon: row.icon,
      media_id: row.mediaId,
      sort_order: row.sortOrder,
      content: row.content,
      created_at: row.createdAt,
      updated_at: row.updatedAt,
    })),
    academy_learners: (snapshot.learners ?? []).map((row) => ({
      id: row.id,
      organization_id: row.organizationId,
      display_name: row.displayName,
      status: row.status,
      linked_driver_id: row.linkedDriverId,
      created_at: row.createdAt,
      updated_at: row.updatedAt,
    })),
    academy_enrolments: snapshot.enrolments.map((row) => ({
      id: row.id,
      organization_id: row.organizationId,
      course_id: row.courseId,
      course_version_id: row.courseVersionId,
      driver_id: row.driverId ?? null,
      learner_id: row.learnerId ?? null,
      cycle_number: row.cycleNumber ?? 1,
      status: row.status,
      completed_at: row.status === "completed" ? row.completedAt ?? row.updatedAt : null,
      created_at: row.createdAt,
      updated_at: row.updatedAt,
    })),
    academy_lesson_progress: snapshot.progress.map((row) => ({
      id: row.id,
      organization_id: snapshot.enrolments.find((enrolment) => enrolment.id === row.enrolmentId)?.organizationId ?? "",
      enrolment_id: row.enrolmentId,
      course_version_id: snapshot.enrolments.find((enrolment) => enrolment.id === row.enrolmentId)?.courseVersionId ?? "",
      lesson_id: row.lessonId,
      status: row.status,
      selected_answer_id: row.selectedAnswerId,
      last_result_correct: row.lastResultCorrect,
      completed_at: row.status === "completed" ? row.completedAt ?? row.updatedAt : null,
      updated_at: row.updatedAt,
    })),
    academy_audit: snapshot.audit.map((row) => ({
      id: row.id,
      organization_id:
        snapshot.courses[0]?.organizationId ??
        snapshot.media[0]?.organizationId ??
        snapshot.enrolments[0]?.organizationId ??
        "",
      actor_user_id: null,
      action: row.action,
      object_type: row.objectType,
      object_id: row.objectId,
      metadata: { ...row.metadata, actor: row.actor },
      created_at: row.createdAt,
    })),
  };
}
