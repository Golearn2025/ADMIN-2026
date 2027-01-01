import { encodeStoredLesson } from "../programme/storage";
import { createAdminClient } from "@/lib/supabase/admin";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AcademyStoreSnapshot,
  EnrolmentRecord,
  LearnerRecord,
  LessonProgressRecord,
} from "../domain";
import { assertAcademyVlNewHost } from "../hosted-db";
import { isUuid } from "../identity";
import { snapshotFromRows } from "./mapping";
import { focalFromObjectPosition } from "../media-library/framing";

import type { AcademyDbRow } from "./types";
import type {
  AcademyAuditWrite,
  AcademyCommandContext,
  AcademyCommandRepository,
} from "./commands";

/** Writes framing columns only when in use, so the unmigrated schema keeps working. */
function framingColumns(prefix: string, next?: string | null, previous?: string | null) {
  if (!next && !previous) return {};
  const focal = next ? focalFromObjectPosition(next) : null;
  return { [`${prefix}_focal_x`]: focal?.x ?? null, [`${prefix}_focal_y`]: focal?.y ?? null };
}

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("Academy hosted repository is server-only.");
  }
}

function assertContext(ctx: AcademyCommandContext) {
  if (!isUuid(ctx.organizationId)) {
    throw new Error("Academy database commands require an organisation UUID.");
  }
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function throwIfError(error: { message: string } | null, fallback: string) {
  if (error) throw new Error(error.message || fallback);
}

function getHostedClient(): SupabaseClient {
  assertServerOnly();
  assertAcademyVlNewHost();
  const client = createAdminClient();
  if (!client) {
    throw new Error("Academy hosted persistence requires the existing server-side Admin client.");
  }
  return client;
}

async function selectOrg(
  client: SupabaseClient,
  table: string,
  organizationId: string,
  columns = "*"
): Promise<AcademyDbRow[]> {
  const { data, error } = await client.from(table).select(columns).eq("organization_id", organizationId);
  throwIfError(error, `Academy read failed for ${table}.`);
  return ((data ?? []) as unknown) as AcademyDbRow[];
}

async function insertAudit(client: SupabaseClient, ctx: AcademyCommandContext, audit: AcademyAuditWrite) {
  const { error } = await client.from("academy_audit").insert({
    organization_id: ctx.organizationId,
    actor_user_id: ctx.actorUserId && isUuid(ctx.actorUserId) ? ctx.actorUserId : null,
    action: audit.action,
    object_type: audit.objectType,
    object_id: audit.objectId,
    metadata: { ...(audit.metadata ?? {}), actor: ctx.actorUserId },
  });
  throwIfError(error, "Academy audit write failed.");
}

async function persistCatalogRows(
  client: SupabaseClient,
  ctx: AcademyCommandContext,
  before: AcademyStoreSnapshot,
  after: AcademyStoreSnapshot
) {
  const org = ctx.organizationId;
  if (after.courses.some((course) => course.organizationId !== org) || after.media.some((item) => item.organizationId !== org)) {
    throw new Error("Academy catalog write is limited to the authorised organisation.");
  }

  for (const media of after.media) {
    if (!before.media.some((item) => item.id === media.id)) {
      const { error } = await client.from("academy_media").insert({
        id: media.id,
        organization_id: org,
        storage_key: media.key,
        kind: media.kind,
        alt: media.alt,
      });
      throwIfError(error, "Academy media insert failed.");
    }
  }

  for (const course of after.courses) {
    const previous = before.courses.find((item) => item.id === course.id);
    if (!previous) {
      const { error } = await client.from("academy_courses").insert({
        id: course.id,
        organization_id: org,
        code: course.code,
        status: "draft",
      });
      throwIfError(error, "Academy course insert failed.");
    }
  }

  for (const version of after.versions) {
    const previous = before.versions.find((item) => item.id === version.id);
    if (!previous) {
      const { error } = await client.from("academy_course_versions").insert({
        id: version.id,
        organization_id: org,
        course_id: version.courseId,
        version_number: version.versionNumber,
        status: version.status,
        title: version.title,
        description: version.description,
        cover_media_id: version.coverMediaId,
        ...framingColumns("cover", version.coverObjectPosition),
        category: version.category,
        audience: version.audience,
        estimated_duration_minutes: version.estimatedDurationMinutes,
        required: version.required,
        language: version.language,
        content_hash: version.contentHash,
        published_at: version.publishedAt,
      });
      throwIfError(error, "Academy course version insert failed.");
    } else if (!sameJson(previous, version) && previous.status === "draft") {
      const { error } = await client
        .from("academy_course_versions")
        .update({
          title: version.title,
          description: version.description,
          cover_media_id: version.coverMediaId,
          ...framingColumns("cover", version.coverObjectPosition, previous.coverObjectPosition),
          category: version.category,
          audience: version.audience,
          estimated_duration_minutes: version.estimatedDurationMinutes,
          required: version.required,
          language: version.language,
          status: version.status,
          content_hash: version.contentHash,
          published_at: version.publishedAt,
          updated_at: new Date().toISOString(),
        })
        .eq("id", version.id)
        .eq("organization_id", org)
        .eq("status", "draft");
      throwIfError(error, "Academy course version update failed.");
    } else if (previous.status === "published" && version.status === "superseded") {
      const { error } = await client
        .from("academy_course_versions")
        .update({ status: "superseded", updated_at: new Date().toISOString() })
        .eq("id", version.id)
        .eq("organization_id", org)
        .eq("status", "published");
      throwIfError(error, "Academy course version supersede failed.");
    }
  }

  for (const course of after.courses) {
    const previous = before.courses.find((item) => item.id === course.id);
    if (
      !previous ||
      previous.status !== course.status ||
      previous.currentDraftVersionId !== course.currentDraftVersionId ||
      previous.currentPublishedVersionId !== course.currentPublishedVersionId ||
      previous.code !== course.code
    ) {
      const { error } = await client
        .from("academy_courses")
        .update({
          code: course.code,
          status: course.status,
          current_draft_version_id: course.currentDraftVersionId,
          current_published_version_id: course.currentPublishedVersionId,
          updated_at: new Date().toISOString(),
        })
        .eq("id", course.id)
        .eq("organization_id", org);
      throwIfError(error, "Academy course update failed.");
    }
  }

  const draftVersionIds = new Set(after.versions.filter((item) => item.status === "draft").map((item) => item.id));
  const beforeDraftVersionIds = new Set(
    before.versions.filter((item) => item.status === "draft").map((item) => item.id)
  );

  const afterLessonIds = new Set(after.lessons.map((item) => item.id));
  for (const lesson of before.lessons) {
    if (!afterLessonIds.has(lesson.id) && beforeDraftVersionIds.has(lesson.courseVersionId)) {
      const { error } = await client.from("academy_lessons").delete().eq("id", lesson.id).eq("organization_id", org);
      throwIfError(error, "Academy lesson delete failed.");
    }
  }

  const afterModuleIds = new Set(after.modules.map((item) => item.id));
  for (const courseModule of before.modules) {
    if (!afterModuleIds.has(courseModule.id) && beforeDraftVersionIds.has(courseModule.courseVersionId)) {
      const { error } = await client.from("academy_modules").delete().eq("id", courseModule.id).eq("organization_id", org);
      throwIfError(error, "Academy module delete failed.");
    }
  }

  for (const courseModule of after.modules) {
    const previous = before.modules.find((item) => item.id === courseModule.id);
    if (!previous) {
      const { error } = await client.from("academy_modules").insert({
        id: courseModule.id,
        organization_id: org,
        course_version_id: courseModule.courseVersionId,
        title: courseModule.title,
        summary: courseModule.summary,
        sort_order: courseModule.sortOrder,
      });
      throwIfError(error, "Academy module insert failed.");
    } else if (!sameJson(previous, courseModule) && draftVersionIds.has(courseModule.courseVersionId)) {
      const { error } = await client
        .from("academy_modules")
        .update({
          title: courseModule.title,
          summary: courseModule.summary,
          sort_order: courseModule.sortOrder,
        })
        .eq("id", courseModule.id)
        .eq("organization_id", org);
      throwIfError(error, "Academy module update failed.");
    }
  }

  for (const lesson of after.lessons) {
    const previous = before.lessons.find((item) => item.id === lesson.id);
    if (!previous) {
      const { error } = await client.from("academy_lessons").insert({
        id: lesson.id,
        organization_id: org,
        module_id: lesson.moduleId,
        course_version_id: lesson.courseVersionId,
        title: lesson.title,
        template: encodeStoredLesson(lesson).template,
        minutes: lesson.minutes,
        icon: lesson.icon,
        media_id: lesson.mediaId,
        ...framingColumns("media", lesson.mediaObjectPosition),
        sort_order: lesson.sortOrder,
        content: encodeStoredLesson(lesson).content,
      });
      throwIfError(error, "Academy lesson insert failed.");
    } else if (!sameJson(previous, lesson) && draftVersionIds.has(lesson.courseVersionId)) {
      const { error } = await client
        .from("academy_lessons")
        .update({
          title: lesson.title,
          template: encodeStoredLesson(lesson).template,
          minutes: lesson.minutes,
          icon: lesson.icon,
          media_id: lesson.mediaId,
          ...framingColumns("media", lesson.mediaObjectPosition, previous.mediaObjectPosition),
          sort_order: lesson.sortOrder,
          content: encodeStoredLesson(lesson).content,
          updated_at: new Date().toISOString(),
        })
        .eq("id", lesson.id)
        .eq("organization_id", org);
      throwIfError(error, "Academy lesson update failed.");
    }
  }

  const beforeAuditIds = new Set(before.audit.map((item) => item.id));
  for (const event of after.audit) {
    if (!beforeAuditIds.has(event.id) && isUuid(event.objectId)) {
      await insertAudit(client, ctx, {
        action: event.action,
        objectType: event.objectType,
        objectId: event.objectId,
        metadata: event.metadata,
      });
    }
  }
}

export function createSupabaseAcademyCommandRepository(): AcademyCommandRepository {
  const client = getHostedClient();

  const repo: AcademyCommandRepository = {
    async readSnapshot(ctx) {
      assertContext(ctx);
      const org = ctx.organizationId;
      const [media, courses, versions, modules, lessons, learners, enrolments, progress, audit, driversResult] =
        await Promise.all([
          selectOrg(client, "academy_media", org),
          selectOrg(client, "academy_courses", org),
          selectOrg(client, "academy_course_versions", org),
          selectOrg(client, "academy_modules", org),
          selectOrg(client, "academy_lessons", org),
          selectOrg(client, "academy_learners", org),
          selectOrg(client, "academy_enrolments", org),
          selectOrg(client, "academy_lesson_progress", org),
          client
            .from("academy_audit")
            .select("*")
            .eq("organization_id", org)
            .order("created_at", { ascending: false })
            .then(({ data, error }) => {
              throwIfError(error, "Academy audit read failed.");
              return ((data ?? []) as unknown) as AcademyDbRow[];
            }),
          client
            .from("drivers")
            .select("id, organization_id, user_id, first_name, last_name, name")
            .eq("organization_id", org)
            .is("deleted_at", null)
            .then(({ data, error }) => {
              throwIfError(error, "Academy driver identity read failed.");
              return ((data ?? []) as unknown) as AcademyDbRow[];
            }),
        ]);

      if (
        [...media, ...courses, ...versions, ...modules, ...lessons, ...learners, ...enrolments, ...progress, ...audit].some(
          (row) => row.organization_id !== org
        )
      ) {
        throw new Error("Academy database read is limited to the authorised organisation.");
      }

      return snapshotFromRows({
        media,
        courses,
        versions,
        modules,
        lessons,
        learners,
        drivers: driversResult,
        enrolments,
        progress,
        audit,
      });
    },

    async persistCatalog(ctx, before, after) {
      assertContext(ctx);
      await persistCatalogRows(client, ctx, before, after);
    },

    async insertLearner(ctx, learner: LearnerRecord, audit) {
      assertContext(ctx);
      if (learner.organizationId !== ctx.organizationId) {
        throw new Error("Academy learner write is limited to the authorised organisation.");
      }
      const { error } = await client.from("academy_learners").insert({
        id: learner.id,
        organization_id: ctx.organizationId,
        display_name: learner.displayName,
        status: learner.status,
      });
      throwIfError(error, "Academy learner insert failed.");
      await insertAudit(client, ctx, audit);
    },

    async updateLearner(ctx, learnerId, patch, audit) {
      assertContext(ctx);
      const { data: current, error: readError } = await client
        .from("academy_learners")
        .select("id")
        .eq("id", learnerId)
        .eq("organization_id", ctx.organizationId)
        .maybeSingle();
      throwIfError(readError, "Academy learner read failed.");
      if (!current) throw new Error("Academy learner was not found.");
      const update: Record<string, string> = { updated_at: new Date().toISOString() };
      if (patch.displayName) update.display_name = patch.displayName;
      if (patch.status) update.status = patch.status;
      const { error } = await client
        .from("academy_learners")
        .update(update)
        .eq("id", learnerId)
        .eq("organization_id", ctx.organizationId);
      throwIfError(error, "Academy learner update failed.");
      await insertAudit(client, ctx, audit);
    },

    async linkLearnerToDriver(ctx, learnerId, driverId) {
      assertContext(ctx);
      const { error } = await client.rpc("academy_link_learner_to_driver", {
        p_organization_id: ctx.organizationId,
        p_learner_id: learnerId,
        p_driver_id: driverId,
      });
      throwIfError(error, "Academy learner conversion failed.");
    },

    async insertEnrolment(ctx, enrolment: EnrolmentRecord, audit) {
      assertContext(ctx);
      if (enrolment.organizationId !== ctx.organizationId) {
        throw new Error("Academy enrolment write is limited to the authorised organisation.");
      }
      const { error } = await client.from("academy_enrolments").insert({
        id: enrolment.id,
        organization_id: ctx.organizationId,
        course_id: enrolment.courseId,
        course_version_id: enrolment.courseVersionId,
        driver_id: enrolment.driverId ?? null,
        learner_id: enrolment.learnerId ?? null,
        cycle_number: enrolment.cycleNumber ?? 1,
        status: enrolment.status,
      });
      throwIfError(error, "Academy enrolment insert failed.");
      await insertAudit(client, ctx, audit);
    },

    async updateEnrolmentStatus(ctx, enrolmentId, status, completedAt, audit) {
      assertContext(ctx);
      const { data, error } = await client
        .from("academy_enrolments")
        .update({
          status,
          completed_at: completedAt,
          updated_at: new Date().toISOString(),
        })
        .eq("id", enrolmentId)
        .eq("organization_id", ctx.organizationId)
        .select("id");
      throwIfError(error, "Academy enrolment update failed.");
      if (!data || data.length === 0) throw new Error("Academy enrolment was not found.");
      await insertAudit(client, ctx, audit);
    },

    async upsertLessonProgress(ctx, progress: LessonProgressRecord, courseVersionId, audit) {
      assertContext(ctx);
      const { error } = await client.from("academy_lesson_progress").upsert(
        {
          id: progress.id,
          organization_id: ctx.organizationId,
          enrolment_id: progress.enrolmentId,
          lesson_id: progress.lessonId,
          course_version_id: courseVersionId,
          status: progress.status,
          selected_answer_id: progress.selectedAnswerId,
          last_result_correct: progress.lastResultCorrect,
          completed_at: progress.completedAt ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "enrolment_id,lesson_id" }
      );
      throwIfError(error, "Academy progress write failed.");
      await insertAudit(client, ctx, audit);
    },

    async withTransaction(fn) {
      return fn(repo);
    },
  };

  return repo;
}

export async function createHostedDraftCourse(
  ctx: AcademyCommandContext,
  input: {
    idempotencyKey: string;
    code: string | null;
    title: string;
    description: string;
    coverMediaId: string | null;
    category: string;
    audience: string;
    estimatedDurationMinutes: number;
    required: boolean;
    language: string;
    moduleTitle: string;
  }
) {
  assertServerOnly();
  assertContext(ctx);
  if (!ctx.actorUserId || !isUuid(ctx.actorUserId)) {
    throw new Error("Academy draft course creation requires an authorised Admin identity.");
  }
  const client = getHostedClient();
  const { data, error } = await client.rpc("academy_create_draft_course", {
    p_organization_id: ctx.organizationId,
    p_actor_user_id: ctx.actorUserId,
    p_idempotency_key: input.idempotencyKey,
    p_code: input.code,
    p_title: input.title,
    p_description: input.description,
    p_cover_media_id: input.coverMediaId,
    p_category: input.category,
    p_audience: input.audience,
    p_estimated_duration_minutes: input.estimatedDurationMinutes,
    p_required: input.required,
    p_language: input.language,
    p_modules: [{ sort_order: 1, title: input.moduleTitle, summary: "", lessons: [] }],
  });
  throwIfError(error, "Academy atomic draft course creation failed.");
  const result = data as { course_id?: string } | null;
  if (!result?.course_id) {
    throw new Error("Academy atomic draft course creation returned no course.");
  }
  return result.course_id;
}

/**
 * Writes an import in module-sized batches. Each batch is one statement, but the whole
 * import is not atomic. Deterministic lesson IDs make a concurrent duplicate fail on the
 * primary key, and updates apply only if the row is unchanged since it was read.
 */
export async function persistHostedImport(
  ctx: AcademyCommandContext,
  before: AcademyStoreSnapshot,
  after: AcademyStoreSnapshot,
  versionId: string
) {
  assertContext(ctx);
  const client = getHostedClient();
  const org = ctx.organizationId;
  const version = after.versions.find((item) => item.id === versionId);
  if (!version || version.status !== "draft") throw new Error("Only draft versions accept imports.");

  const knownModules = new Map(before.modules.map((item) => [item.id, item]));
  const knownLessons = new Map(before.lessons.map((item) => [item.id, item]));
  for (const courseModule of after.modules.filter((item) => item.courseVersionId === versionId)) {
    const previous = knownModules.get(courseModule.id);
    if (!previous) {
      const { error } = await client.from("academy_modules").insert({
        id: courseModule.id, organization_id: org, course_version_id: versionId,
        title: courseModule.title, summary: courseModule.summary, sort_order: courseModule.sortOrder,
      });
      throwIfError(error, "Academy module insert failed.");
    } else if (previous.summary !== courseModule.summary) {
      const { error } = await client.from("academy_modules").update({ summary: courseModule.summary })
        .eq("id", courseModule.id).eq("organization_id", org).eq("summary", previous.summary);
      throwIfError(error, "Academy module update failed.");
    }
    const lessons = after.lessons.filter((item) => item.moduleId === courseModule.id);
    const added = lessons.filter((item) => !knownLessons.has(item.id));
    if (added.length) {
      const { error } = await client.from("academy_lessons").insert(added.map((lesson) => ({
        id: lesson.id, organization_id: org, module_id: lesson.moduleId, course_version_id: versionId,
        title: lesson.title, minutes: lesson.minutes, icon: lesson.icon, media_id: lesson.mediaId,
        ...framingColumns("media", lesson.mediaObjectPosition),
        sort_order: lesson.sortOrder, ...encodeStoredLesson(lesson),
      })));
      throwIfError(error, "Academy lesson insert failed.");
    }
    for (const lesson of lessons) {
      const old = knownLessons.get(lesson.id);
      if (!old || sameJson(old, lesson)) continue;
      const { data, error } = await client.from("academy_lessons").update({
        title: lesson.title, minutes: lesson.minutes, icon: lesson.icon, media_id: lesson.mediaId,
        ...framingColumns("media", lesson.mediaObjectPosition, old.mediaObjectPosition),
        ...encodeStoredLesson(lesson), updated_at: new Date().toISOString(),
      }).eq("id", lesson.id).eq("organization_id", org).eq("updated_at", old.updatedAt).select("id");
      throwIfError(error, "Academy lesson update failed.");
      if (!data?.length) throw new Error("A lesson changed while saving.");
    }
  }
  const oldVersion = before.versions.find((item) => item.id === versionId);
  if (oldVersion && oldVersion.estimatedDurationMinutes !== version.estimatedDurationMinutes) {
    const { error } = await client.from("academy_course_versions")
      .update({ estimated_duration_minutes: version.estimatedDurationMinutes, updated_at: new Date().toISOString() })
      .eq("id", versionId).eq("organization_id", org).eq("status", "draft");
    throwIfError(error, "Academy course duration update failed.");
  }
  const knownAudit = new Set(before.audit.map((item) => item.id));
  for (const event of after.audit) {
    if (!knownAudit.has(event.id) && isUuid(event.objectId)) await insertAudit(client, ctx, event);
  }
}
