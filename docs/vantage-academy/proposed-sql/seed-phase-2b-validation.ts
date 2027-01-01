/**
 * Reusable synthetic Academy Phase 2B validation records.
 * Disposable local PostgreSQL only. Never points at VL NEW or production.
 */
import { randomUUID } from "node:crypto";
import { academyCommandContext, getAcademyCommandRepository } from "../../../lib/academy/runtime";
import { closeAcademyPostgresPool, withAcademyClient } from "../../../lib/academy/repository/postgres-pool";
import {
  dbAddLesson,
  dbAddModule,
  dbConvertLearnerToDriver,
  dbCreateCourse,
  dbCreateExternalLearner,
  dbCreateLocalPublishedSnapshot,
  dbEnrolIdentity,
  dbGetLearnerDetail,
  dbSimulateProgress,
  dbStartRecertification,
  dbUpdateCourse,
} from "../../../lib/academy/services/database";

const ORG_A = "11111111-1111-4111-8111-111111111111";
const ACTOR = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01";
const DRIVER_ADA = "33333333-3333-4333-8333-333333333331";

async function insertDriver(id: string, firstName: string) {
  await withAcademyClient(async (client) => {
    await client.query(
      `insert into public.drivers (id, organization_id, first_name, last_name, name)
       values ($1, $2, $3, 'Synthetic', $4)
       on conflict (id) do nothing`,
      [id, ORG_A, firstName, `${firstName} Synthetic`]
    );
  });
}

async function main() {
  if (process.env.ACADEMY_LOCAL_DATABASE !== "1" || !process.env.ACADEMY_DATABASE_URL) {
    throw new Error("Validation seed requires ACADEMY_LOCAL_DATABASE=1 and a localhost ACADEMY_DATABASE_URL.");
  }
  process.env.ACADEMY_LOCAL_DEV = "1";
  process.env.ACADEMY_LOCAL_SIMULATION = "1";

  const draft = await dbCreateCourse(ORG_A, ACTOR, { title: "Validation draft course" });
  const published = await dbCreateCourse(ORG_A, ACTOR, { title: "Validation published course" });
  const moduleAdded = await dbAddModule(ORG_A, ACTOR, published.course.id, { title: "Arrival", summary: "Pickup" });
  const moduleId = moduleAdded.modules[0]?.id;
  if (!moduleId) throw new Error("Validation module was not created.");
  await dbAddLesson(ORG_A, ACTOR, published.course.id, moduleId, {
    title: "Greeting",
    template: "text",
    statement: "Hello.",
  });
  await dbAddLesson(ORG_A, ACTOR, published.course.id, moduleId, {
    title: "Knowledge check",
    template: "knowledge_check",
    statement: "Confirm the greeting.",
  });
  const firstPublish = await dbCreateLocalPublishedSnapshot(ORG_A, ACTOR, published.course.id);
  const originalVersionId = firstPublish.course.publishedVersionId;
  if (!originalVersionId) throw new Error("Initial published version missing.");

  const partialLearner = await dbCreateExternalLearner(ORG_A, ACTOR, { displayName: "Validation Partial Learner" });
  const completedLearner = await dbCreateExternalLearner(ORG_A, ACTOR, { displayName: "Validation Completed Learner" });
  const linkedLearner = await dbCreateExternalLearner(ORG_A, ACTOR, { displayName: "Validation Linked Learner" });
  process.env.ACADEMY_SIMULATION_LEARNER_ID = partialLearner.id;

  const partialEnrolment = await dbEnrolIdentity(ORG_A, ACTOR, {
    courseId: published.course.id,
    learnerId: partialLearner.id,
  });
  const snapshot = await getAcademyCommandRepository().readSnapshot(academyCommandContext(ORG_A, ACTOR));
  const originalLessons = snapshot.lessons
    .filter((item) => item.courseVersionId === originalVersionId)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  await dbSimulateProgress(ORG_A, ACTOR, {
    enrolmentId: partialEnrolment.id,
    lessonId: originalLessons[0]!.id,
    action: "complete",
  });

  process.env.ACADEMY_SIMULATION_LEARNER_ID = completedLearner.id;
  const completedEnrolment = await dbEnrolIdentity(ORG_A, ACTOR, {
    courseId: published.course.id,
    learnerId: completedLearner.id,
  });
  for (const lesson of originalLessons) {
    if (lesson.content.practice) {
      await dbSimulateProgress(ORG_A, ACTOR, {
        enrolmentId: completedEnrolment.id,
        lessonId: lesson.id,
        action: "answer",
        answerId: lesson.content.practice.correctAnswerId,
      });
    }
    await dbSimulateProgress(ORG_A, ACTOR, {
      enrolmentId: completedEnrolment.id,
      lessonId: lesson.id,
      action: "complete",
    });
  }

  process.env.ACADEMY_SIMULATION_LEARNER_ID = linkedLearner.id;
  const linkedEnrolment = await dbEnrolIdentity(ORG_A, ACTOR, {
    courseId: published.course.id,
    learnerId: linkedLearner.id,
  });
  await dbSimulateProgress(ORG_A, ACTOR, {
    enrolmentId: linkedEnrolment.id,
    lessonId: originalLessons[0]!.id,
    action: "complete",
  });

  await dbUpdateCourse(ORG_A, ACTOR, published.course.id, { title: "Validation published course v2" });
  const secondPublish = await dbCreateLocalPublishedSnapshot(ORG_A, ACTOR, published.course.id);

  const convertDriver = randomUUID();
  await insertDriver(convertDriver, "Linked");
  await dbConvertLearnerToDriver(ORG_A, ACTOR, linkedLearner.id, convertDriver);
  const rejected = await dbEnrolIdentity(ORG_A, ACTOR, {
    courseId: published.course.id,
    learnerId: linkedLearner.id,
  }).catch(() => null);
  if (rejected) {
    throw new Error("Converted learner enrolment should have been rejected.");
  }

  const recertDriver = DRIVER_ADA;
  const firstDriverEnrolment = await dbEnrolIdentity(ORG_A, ACTOR, {
    courseId: published.course.id,
    driverId: recertDriver,
  });
  await getAcademyCommandRepository().updateEnrolmentStatus(
    academyCommandContext(ORG_A, ACTOR),
    firstDriverEnrolment.id,
    "completed",
    new Date().toISOString(),
    {
      action: "enrolment.complete",
      objectType: "enrolment",
      objectId: firstDriverEnrolment.id,
    }
  );
  const recert = await dbStartRecertification(ORG_A, ACTOR, {
    courseId: published.course.id,
    driverId: recertDriver,
  });

  const partialDetail = await dbGetLearnerDetail(ORG_A, ACTOR, partialLearner.id);
  const completedDetail = await dbGetLearnerDetail(ORG_A, ACTOR, completedLearner.id);
  console.log(
    JSON.stringify(
      {
        draftCourseId: draft.course.id,
        publishedCourseId: published.course.id,
        originalVersionId,
        newerVersionId: secondPublish.course.publishedVersionId,
        partialLearnerId: partialLearner.id,
        completedLearnerId: completedLearner.id,
        linkedLearnerId: linkedLearner.id,
        linkedDriverId: convertDriver,
        linkedEnrolmentId: linkedEnrolment.id,
        partialEnrolmentId: partialEnrolment.id,
        completedEnrolmentId: completedEnrolment.id,
        recertificationEnrolmentId: recert.id,
        partialProgress: partialDetail.enrolments[0]?.progressPercent,
        completedStatus: completedDetail.enrolments[0]?.status,
        restrictedMemberId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03",
        academyAdminId: ACTOR,
        orgA: ORG_A,
        orgB: "22222222-2222-4222-8222-222222222222",
      },
      null,
      2
    )
  );
  await closeAcademyPostgresPool();
}

main().catch(async (error) => {
  console.error(error);
  await closeAcademyPostgresPool();
  process.exit(1);
});
