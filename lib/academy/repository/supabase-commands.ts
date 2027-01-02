import { collapseQuestions } from "../programme/bank";
import { AcademyServiceError } from "../services/helpers";
import { CONFLICT_MESSAGE } from "../services/revision";
import { buildDraftChanges, changedDraft } from "./draft-changes";
import { createAdminClient } from "@/lib/supabase/admin";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AcademyStoreSnapshot, LearnerRecord } from "../domain";
import { assertAcademyVlNewHost } from "../hosted-db";
import { isUuid } from "../identity";
import { snapshotFromRows } from "./mapping";
import { EXACT, readAll, readAllIn } from "./read-all";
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

async function selectOrg(client: SupabaseClient, table: string, organizationId: string): Promise<AcademyDbRow[]> {
  return readAll<AcademyDbRow>(() => client.from(table).select("*", EXACT).eq("organization_id", organizationId), "id", `Academy read failed for ${table}.`);
}

/** Only what one learner's journey needs: their enrolments, progress and enrolled versions. */
export async function readHostedLearnerSnapshot(organizationId: string, personId: string, client: SupabaseClient = getHostedClient()): Promise<AcademyStoreSnapshot> {
  if (!isUuid(organizationId) || !isUuid(personId)) throw new AcademyServiceError("Academy access is incomplete.", 401);
  const from = (table: string) => client.from(table).select("*", EXACT).eq("organization_id", organizationId);
  const among = (table: string, column: string, ids: string[]) => readAllIn<AcademyDbRow>(ids, (c) => from(table).in(column, c));
  const ids = (rows: AcademyDbRow[], column: string) => rows.map((r) => r[column]).filter((v): v is string => typeof v === "string");
  const learners = await readAll<AcademyDbRow>(() => from("academy_learners").or(`id.eq.${personId},linked_driver_id.eq.${personId}`));
  const [asDriver, asLearner] = await Promise.all([among("academy_enrolments", "driver_id", [personId]), among("academy_enrolments", "learner_id", ids(learners, "id"))]);
  const enrolments = [...asDriver, ...asLearner];
  const versionIds = ids(enrolments, "course_version_id");
  const [courses, versions, modules, lessons, progress] = await Promise.all([
    among("academy_courses", "id", ids(enrolments, "course_id")),
    among("academy_course_versions", "id", versionIds),
    among("academy_modules", "course_version_id", versionIds),
    among("academy_lessons", "course_version_id", versionIds),
    among("academy_lesson_progress", "enrolment_id", ids(enrolments, "id")),
  ]);
  const media = await among("academy_media", "id", [...ids(versions, "cover_media_id"), ...ids(lessons, "media_id")]);
  return snapshotFromRows({ media, courses, versions, modules, lessons, learners, drivers: [], enrolments, progress, audit: [] });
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

  // The question bank goes first when rows are written one by one.
  const ordered = collapseQuestions(after.lessons).sort((a, b) => Number(b.template === "final_assessment") - Number(a.template === "final_assessment"));
  for (const lesson of ordered) {
    const previous = before.lessons.find((item) => item.id === lesson.id);
    if (!previous) {
      const { error } = await client.from("academy_lessons").insert({
        id: lesson.id,
        organization_id: org,
        module_id: lesson.moduleId,
        course_version_id: lesson.courseVersionId,
        title: lesson.title,
        template: lesson.template,
        minutes: lesson.minutes,
        icon: lesson.icon,
        media_id: lesson.mediaId,
        ...framingColumns("media", lesson.mediaObjectPosition),
        sort_order: lesson.sortOrder,
        content: lesson.content,
      });
      throwIfError(error, "Academy lesson insert failed.");
    } else if (!sameJson(previous, lesson) && draftVersionIds.has(lesson.courseVersionId)) {
      const { data, error } = await client
        .from("academy_lessons")
        .update({
          title: lesson.title,
          template: lesson.template,
          minutes: lesson.minutes,
          icon: lesson.icon,
          media_id: lesson.mediaId,
          ...framingColumns("media", lesson.mediaObjectPosition, previous.mediaObjectPosition),
          sort_order: lesson.sortOrder,
          content: lesson.content,
          updated_at: new Date().toISOString(),
        })
        .eq("id", lesson.id)
        .eq("organization_id", org)
        .eq("updated_at", previous.updatedAt)
        .select("id");
      throwIfError(error, "Academy lesson update failed.");
      if (!data?.length) throw new AcademyServiceError(CONFLICT_MESSAGE, 409);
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

export function createSupabaseAcademyCommandRepository(client: SupabaseClient = getHostedClient()): AcademyCommandRepository {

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
          selectOrg(client, "academy_audit", org).then((rows) => rows.sort((x, y) => Date.parse(String(y.created_at)) - Date.parse(String(x.created_at)))),
          readAll<AcademyDbRow>(() => client.from("drivers")
            .select("id, organization_id, auth_user_id, status, first_name, last_name, name", EXACT)
            .eq("organization_id", org).is("deleted_at", null), "id", "Academy driver identity read failed."),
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
      const versionId = changedDraft(before, after);
      if (versionId && (await hostedContentReady(client))) return saveHostedDraft(ctx, before, after, versionId, false, client);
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

    // Enrolment and progress change only through the atomic commands of migration 006.
    async insertEnrolment() { throw new AcademyServiceError("Enrolment uses the Academy enrolment command.", 409); },
    async updateEnrolmentStatus() { throw new AcademyServiceError("Enrolment uses the Academy enrolment command.", 409); },
    async upsertLessonProgress() { throw new AcademyServiceError("Progress uses the Academy learning command.", 409); },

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

export type DraftImportResult = { replayed: boolean; duration: number; outcome: unknown };

const IMPORT_COMMAND = "academy_apply_import";

/** True once migration 005 is applied. */
export async function hostedContentReady(client: SupabaseClient = getHostedClient()): Promise<boolean> {
  const { data, error } = await client.rpc("academy_content_schema_version");
  if (!error) return data === 1;
  if (error.code === "PGRST202" || error.code === "42883") return false;
  throw new Error(error.message || "Academy schema check failed.");
}

function actorOf(ctx: AcademyCommandContext) {
  assertContext(ctx);
  if (!ctx.actorUserId || !isUuid(ctx.actorUserId)) throw new AcademyServiceError("An authorised Admin identity is required.", 403);
  return ctx.actorUserId;
}

function draftError(error: { code?: string; message: string }): Error {
  if (error.code === "PT409" || error.code === "23505" || error.code === "40P01") return new AcademyServiceError(CONFLICT_MESSAGE, 409);
  if (error.code === "42501") return new AcademyServiceError("You are not allowed to change this course.", 403);
  return new Error(error.message || "Academy draft write failed.");
}

export async function saveHostedDraft(
  ctx: AcademyCommandContext, before: AcademyStoreSnapshot, after: AcademyStoreSnapshot, versionId: string,
  exact = false, client: SupabaseClient = getHostedClient()
) {
  const actor = actorOf(ctx);
  const { error } = await client.rpc("academy_save_draft", {
    p_organization_id: ctx.organizationId, p_actor_user_id: actor, p_version_id: versionId,
    p_changes: buildDraftChanges(before, after, versionId, { exact }),
  });
  if (error) throw draftError(error);
}

export async function findHostedImport(ctx: AcademyCommandContext, key: string, fingerprint: string, client: SupabaseClient = getHostedClient()): Promise<DraftImportResult | null> {
  assertContext(ctx);
  const { data, error } = await client.from("academy_command_idempotency").select("request_fingerprint, result")
    .eq("organization_id", ctx.organizationId).eq("command", IMPORT_COMMAND).eq("idempotency_key", key).maybeSingle();
  throwIfError(error, "Academy import lookup failed.");
  if (!data) return null;
  if (data.request_fingerprint !== fingerprint) throw new AcademyServiceError("This import request was already used for different content.", 409);
  return { ...(data.result as DraftImportResult), replayed: true };
}

/** All rows, the audit event and the idempotency record are written in one transaction. */
export async function applyHostedImport(
  ctx: AcademyCommandContext,
  input: { before: AcademyStoreSnapshot; after: AcademyStoreSnapshot; versionId: string; key: string; fingerprint: string; imported: Map<string, "replaced" | "linked">; outcome: unknown },
  client: SupabaseClient = getHostedClient()
): Promise<DraftImportResult> {
  const actor = actorOf(ctx);
  const { data, error } = await client.rpc("academy_apply_import", {
    p_organization_id: ctx.organizationId, p_actor_user_id: actor, p_version_id: input.versionId,
    p_idempotency_key: input.key, p_request_fingerprint: input.fingerprint,
    p_changes: buildDraftChanges(input.before, input.after, input.versionId, { imported: input.imported }),
    p_outcome: input.outcome,
  });
  if (error) throw draftError(error);
  return data as DraftImportResult;
}

/** True once migration 006 is applied. */
export async function hostedLifecycleReady(client: SupabaseClient = getHostedClient()): Promise<boolean> {
  const { data, error } = await client.rpc("academy_lifecycle_schema_version");
  if (!error) return data === 1;
  if (error.code === "PGRST202" || error.code === "42883") return false;
  throw new Error(error.message || "Academy schema check failed.");
}

const LIFECYCLE_STATUS: Record<string, number> = { PT404: 404, PT409: 409, PT422: 422 };

/** Runs one atomic command of migration 006. */
export async function hostedLifecycleCommand<T>(organizationId: string, fn: string, args: Record<string, unknown>, client: SupabaseClient = getHostedClient()): Promise<T> {
  if (!isUuid(organizationId)) throw new AcademyServiceError("Academy access is incomplete.", 401);
  const { data, error } = await client.rpc(fn, { ...args, p_organization_id: organizationId });
  if (!error) return data as T;
  if (error.code && LIFECYCLE_STATUS[error.code]) throw new AcademyServiceError(`${error.message}.`, LIFECYCLE_STATUS[error.code]);
  if (error.code === "42501") throw new AcademyServiceError("You are not allowed to make this change.", 403);
  if (error.code === "23505" || error.code === "40P01") throw new AcademyServiceError("This changed in another window. Reload the page and try again.", 409);
  if (error.code === "PGRST202" || error.code === "42883") throw new AcademyServiceError("Publishing and enrolment are not available yet.", 503);
  console.error("Academy command failed", fn, error.code);
  throw new AcademyServiceError("The change could not be confirmed. Reload the page to check before trying again.", 500);
}

/** Finds the driver or external learner behind a verified sign-in. Read-only. */
export async function findHostedLearnerIdentity(authUserId: string, client: SupabaseClient = getHostedClient()) {
  if (!isUuid(authUserId)) return null;
  const driver = await client.from("drivers").select("id, organization_id, status").eq("auth_user_id", authUserId).is("deleted_at", null).maybeSingle();
  throwIfError(driver.error, "Academy identity read failed.");
  if (driver.data) {
    return driver.data.status === "inactive" || !driver.data.organization_id ? null : { organizationId: String(driver.data.organization_id), personId: String(driver.data.id) };
  }
  const learner = await client.from("academy_learners").select("id, organization_id").eq("auth_user_id", authUserId).is("linked_driver_id", null).neq("status", "withdrawn").limit(2);
  throwIfError(learner.error, "Academy identity read failed.");
  // An identity in several organisations is ambiguous, so it is refused.
  return learner.data?.length === 1 ? { organizationId: String(learner.data[0].organization_id), personId: String(learner.data[0].id) } : null;
}
