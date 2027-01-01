import { encodeStoredLesson } from "../programme/storage";
import type { PoolClient } from "pg";
import type {
  AcademyStoreSnapshot,
  EnrolmentRecord,
  LearnerRecord,
  LessonProgressRecord,
} from "../domain";
import { isUuid } from "../identity";
import { snapshotFromRows } from "./mapping";
import type { AcademyDbRow } from "./types";
import type {
  AcademyAuditWrite,
  AcademyCommandContext,
  AcademyCommandRepository,
} from "./commands";
import { academyQuery, withAcademyClient } from "./postgres-pool";

function assertContext(ctx: AcademyCommandContext) {
  if (!isUuid(ctx.organizationId)) {
    throw new Error("Academy database commands require an organisation UUID.");
  }
}

function asRows(rows: AcademyDbRow[]): AcademyDbRow[] {
  return rows;
}

async function insertAudit(client: PoolClient, ctx: AcademyCommandContext, audit: AcademyAuditWrite) {
  await academyQuery(
    client,
    `insert into public.academy_audit
      (organization_id, actor_user_id, action, object_type, object_id, metadata)
     values ($1, $2, $3, $4, $5, $6::jsonb)`,
    [
      ctx.organizationId,
      ctx.actorUserId && isUuid(ctx.actorUserId) ? ctx.actorUserId : null,
      audit.action,
      audit.objectType,
      audit.objectId,
      JSON.stringify({ ...(audit.metadata ?? {}), actor: ctx.actorUserId }),
    ]
  );
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function createPostgresAcademyCommandRepository(existing?: PoolClient): AcademyCommandRepository {
  const run = async <T>(fn: (client: PoolClient) => Promise<T>): Promise<T> => {
    if (existing) return fn(existing);
    return withAcademyClient(fn);
  };

  const runTx = async <T>(fn: (client: PoolClient) => Promise<T>): Promise<T> => {
    if (existing) return fn(existing);
    return withAcademyClient(async (client) => {
      await client.query("begin");
      try {
        const result = await fn(client);
        await client.query("commit");
        return result;
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    });
  };

  const repo: AcademyCommandRepository = {
    async readSnapshot(ctx) {
      assertContext(ctx);
      return run(async (client) => {
        const org = ctx.organizationId;
        const media = await academyQuery<AcademyDbRow>(
          client,
          "select * from public.academy_media where organization_id = $1",
          [org]
        );
        const courses = await academyQuery<AcademyDbRow>(
          client,
          "select * from public.academy_courses where organization_id = $1",
          [org]
        );
        const versions = await academyQuery<AcademyDbRow>(
          client,
          "select * from public.academy_course_versions where organization_id = $1",
          [org]
        );
        const modules = await academyQuery<AcademyDbRow>(
          client,
          "select * from public.academy_modules where organization_id = $1",
          [org]
        );
        const lessons = await academyQuery<AcademyDbRow>(
          client,
          "select * from public.academy_lessons where organization_id = $1",
          [org]
        );
        const learners = await academyQuery<AcademyDbRow>(
          client,
          "select * from public.academy_learners where organization_id = $1",
          [org]
        );
        const enrolments = await academyQuery<AcademyDbRow>(
          client,
          "select * from public.academy_enrolments where organization_id = $1",
          [org]
        );
        const progress = await academyQuery<AcademyDbRow>(
          client,
          "select * from public.academy_lesson_progress where organization_id = $1",
          [org]
        );
        const audit = await academyQuery<AcademyDbRow>(
          client,
          "select * from public.academy_audit where organization_id = $1 order by created_at desc",
          [org]
        );
        const drivers = await academyQuery<AcademyDbRow>(
          client,
          `select id, organization_id, user_id, first_name, last_name, name
           from public.drivers
           where organization_id = $1 and deleted_at is null`,
          [org]
        );
        if (
          [...media, ...courses, ...versions, ...modules, ...lessons, ...learners, ...enrolments, ...progress, ...audit].some(
            (row) => row.organization_id !== org
          )
        ) {
          throw new Error("Academy database read is limited to the authorised organisation.");
        }
        return snapshotFromRows({
          media: asRows(media),
          courses: asRows(courses),
          versions: asRows(versions),
          modules: asRows(modules),
          lessons: asRows(lessons),
          learners: asRows(learners),
          drivers: asRows(drivers),
          enrolments: asRows(enrolments),
          progress: asRows(progress),
          audit: asRows(audit),
        });
      });
    },

    async persistCatalog(ctx, before, after) {
      assertContext(ctx);
      await run(async (client) => {
        const started = !existing;
        if (started) await client.query("begin");
        try {
          await persistCatalogRows(client, ctx, before, after);
          if (started) await client.query("commit");
        } catch (error) {
          if (started) await client.query("rollback");
          throw error;
        }
      });
    },

    async insertLearner(ctx, learner, audit) {
      assertContext(ctx);
      await runTx(async (client) => {
        await academyQuery(
          client,
          `insert into public.academy_learners
            (id, organization_id, display_name, status)
           values ($1, $2, $3, $4)`,
          [learner.id, ctx.organizationId, learner.displayName, learner.status]
        );
        await insertAudit(client, ctx, audit);
      });
    },

    async updateLearner(ctx, learnerId, patch, audit) {
      assertContext(ctx);
      await runTx(async (client) => {
        const current = await academyQuery<{ id: string }>(
          client,
          "select id from public.academy_learners where id = $1 and organization_id = $2",
          [learnerId, ctx.organizationId]
        );
        if (current.length === 0) throw new Error("Academy learner was not found.");
        await academyQuery(
          client,
          `update public.academy_learners
           set display_name = coalesce($3, display_name),
               status = coalesce($4, status),
               updated_at = now()
           where id = $1 and organization_id = $2`,
          [learnerId, ctx.organizationId, patch.displayName ?? null, patch.status ?? null]
        );
        await insertAudit(client, ctx, audit);
      });
    },

    async linkLearnerToDriver(ctx, learnerId, driverId) {
      assertContext(ctx);
      await run(async (client) => {
        await academyQuery(client, "select public.academy_link_learner_to_driver($1, $2, $3)", [
          ctx.organizationId,
          learnerId,
          driverId,
        ]);
      });
    },

    async insertEnrolment(ctx, enrolment, audit) {
      assertContext(ctx);
      await runTx(async (client) => {
        await academyQuery(
          client,
          `insert into public.academy_enrolments
            (id, organization_id, course_id, course_version_id, driver_id, learner_id, cycle_number, status)
           values ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            enrolment.id,
            ctx.organizationId,
            enrolment.courseId,
            enrolment.courseVersionId,
            enrolment.driverId ?? null,
            enrolment.learnerId ?? null,
            enrolment.cycleNumber ?? 1,
            enrolment.status,
          ]
        );
        await insertAudit(client, ctx, audit);
      });
    },

    async updateEnrolmentStatus(ctx, enrolmentId, status, completedAt, audit) {
      assertContext(ctx);
      await runTx(async (client) => {
        const updated = await academyQuery<{ id: string }>(
          client,
          `update public.academy_enrolments
           set status = $3, completed_at = $4, updated_at = now()
           where id = $1 and organization_id = $2
           returning id`,
          [enrolmentId, ctx.organizationId, status, completedAt]
        );
        if (updated.length === 0) throw new Error("Academy enrolment was not found.");
        await insertAudit(client, ctx, audit);
      });
    },

    async upsertLessonProgress(ctx, progress, courseVersionId, audit) {
      assertContext(ctx);
      await runTx(async (client) => {
        await academyQuery(
          client,
          `insert into public.academy_lesson_progress
            (id, organization_id, enrolment_id, lesson_id, course_version_id, status, selected_answer_id, last_result_correct, completed_at)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           on conflict (enrolment_id, lesson_id) do update
             set status = excluded.status,
                 selected_answer_id = excluded.selected_answer_id,
                 last_result_correct = excluded.last_result_correct,
                 completed_at = excluded.completed_at,
                 updated_at = now()`,
          [
            progress.id,
            ctx.organizationId,
            progress.enrolmentId,
            progress.lessonId,
            courseVersionId,
            progress.status,
            progress.selectedAnswerId,
            progress.lastResultCorrect,
            progress.completedAt ?? null,
          ]
        );
        await insertAudit(client, ctx, audit);
      });
    },

    async withTransaction(fn) {
      return withAcademyClient(async (client) => {
        await client.query("begin");
        try {
          const result = await fn(createPostgresAcademyCommandRepository(client));
          await client.query("commit");
          return result;
        } catch (error) {
          await client.query("rollback");
          throw error;
        }
      });
    },
  };

  return repo;
}

async function persistCatalogRows(
  client: PoolClient,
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
      await academyQuery(
        client,
        `insert into public.academy_media (id, organization_id, storage_key, kind, alt)
         values ($1, $2, $3, $4, $5)`,
        [media.id, org, media.key, media.kind, media.alt]
      );
    }
  }

  for (const course of after.courses) {
    const previous = before.courses.find((item) => item.id === course.id);
    if (!previous) {
      await academyQuery(
        client,
        `insert into public.academy_courses (id, organization_id, code, status)
         values ($1, $2, $3, $4)`,
        [course.id, org, course.code, "draft"]
      );
    }
  }

  for (const version of after.versions) {
    const previous = before.versions.find((item) => item.id === version.id);
    if (!previous) {
      await academyQuery(
        client,
        `insert into public.academy_course_versions (
           id, organization_id, course_id, version_number, status, title, description, cover_media_id,
           category, audience, estimated_duration_minutes, required, language, content_hash, published_at
         ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [
          version.id,
          org,
          version.courseId,
          version.versionNumber,
          version.status,
          version.title,
          version.description,
          version.coverMediaId,
          version.category,
          version.audience,
          version.estimatedDurationMinutes,
          version.required,
          version.language,
          version.contentHash,
          version.publishedAt,
        ]
      );
    } else if (!sameJson(previous, version) && previous.status === "draft") {
      await academyQuery(
        client,
        `update public.academy_course_versions
         set title = $3, description = $4, cover_media_id = $5, category = $6, audience = $7,
             estimated_duration_minutes = $8, required = $9, language = $10, status = $11,
             content_hash = $12, published_at = $13, updated_at = now()
         where id = $1 and organization_id = $2 and status = 'draft'`,
        [
          version.id,
          org,
          version.title,
          version.description,
          version.coverMediaId,
          version.category,
          version.audience,
          version.estimatedDurationMinutes,
          version.required,
          version.language,
          version.status,
          version.contentHash,
          version.publishedAt,
        ]
      );
    } else if (previous.status === "published" && version.status === "superseded") {
      await academyQuery(
        client,
        `update public.academy_course_versions
         set status = 'superseded', updated_at = now()
         where id = $1 and organization_id = $2 and status = 'published'`,
        [version.id, org]
      );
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
      await academyQuery(
        client,
        `update public.academy_courses
         set code = $3, status = $4, current_draft_version_id = $5, current_published_version_id = $6, updated_at = now()
         where id = $1 and organization_id = $2`,
        [
          course.id,
          org,
          course.code,
          course.status,
          course.currentDraftVersionId,
          course.currentPublishedVersionId,
        ]
      );
    }
  }

  const draftVersionIds = new Set(
    after.versions.filter((item) => item.status === "draft").map((item) => item.id)
  );
  const beforeDraftVersionIds = new Set(
    before.versions.filter((item) => item.status === "draft").map((item) => item.id)
  );

  const afterModuleIds = new Set(after.modules.map((item) => item.id));
  for (const courseModule of before.modules) {
    if (!afterModuleIds.has(courseModule.id) && beforeDraftVersionIds.has(courseModule.courseVersionId)) {
      await academyQuery(client, "delete from public.academy_modules where id = $1 and organization_id = $2", [
        courseModule.id,
        org,
      ]);
    }
  }

  for (const courseModule of after.modules) {
    const previous = before.modules.find((item) => item.id === courseModule.id);
    if (!previous) {
      await academyQuery(
        client,
        `insert into public.academy_modules (id, organization_id, course_version_id, title, summary, sort_order)
         values ($1, $2, $3, $4, $5, $6)`,
        [courseModule.id, org, courseModule.courseVersionId, courseModule.title, courseModule.summary, courseModule.sortOrder]
      );
    } else if (!sameJson(previous, courseModule) && draftVersionIds.has(courseModule.courseVersionId)) {
      await academyQuery(
        client,
        `update public.academy_modules
         set title = $3, summary = $4, sort_order = $5
         where id = $1 and organization_id = $2`,
        [courseModule.id, org, courseModule.title, courseModule.summary, courseModule.sortOrder]
      );
    }
  }

  const afterLessonIds = new Set(after.lessons.map((item) => item.id));
  for (const lesson of before.lessons) {
    if (!afterLessonIds.has(lesson.id) && beforeDraftVersionIds.has(lesson.courseVersionId)) {
      await academyQuery(client, "delete from public.academy_lessons where id = $1 and organization_id = $2", [
        lesson.id,
        org,
      ]);
    }
  }

  for (const lesson of after.lessons) {
    const previous = before.lessons.find((item) => item.id === lesson.id);
    if (!previous) {
      await academyQuery(
        client,
        `insert into public.academy_lessons (
           id, organization_id, module_id, course_version_id, title, template, minutes, icon, media_id, sort_order, content
         ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)`,
        [
          lesson.id,
          org,
          lesson.moduleId,
          lesson.courseVersionId,
          lesson.title,
          encodeStoredLesson(lesson).template,
          lesson.minutes,
          lesson.icon,
          lesson.mediaId,
          lesson.sortOrder,
          JSON.stringify(encodeStoredLesson(lesson).content),
        ]
      );
    } else if (!sameJson(previous, lesson) && draftVersionIds.has(lesson.courseVersionId)) {
      await academyQuery(
        client,
        `update public.academy_lessons
         set title = $3, template = $4, minutes = $5, icon = $6, media_id = $7, sort_order = $8, content = $9::jsonb, updated_at = now()
         where id = $1 and organization_id = $2`,
        [
          lesson.id,
          org,
          lesson.title,
          encodeStoredLesson(lesson).template,
          lesson.minutes,
          lesson.icon,
          lesson.mediaId,
          lesson.sortOrder,
          JSON.stringify(encodeStoredLesson(lesson).content),
        ]
      );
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

export function createAcademyCommandContext(organizationId: string, actorUserId: string | null): AcademyCommandContext {
  return { organizationId, actorUserId };
}
