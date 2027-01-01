import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { randomUUID } from "node:crypto";
import { academyCommandContext, getAcademyCommandRepository } from "./runtime";
import { closeAcademyPostgresPool, withAcademyClient } from "./repository/postgres-pool";
import {
  dbAddLesson,
  dbAddModule,
  dbConvertLearnerToDriver,
  dbCreateCourse,
  dbCreateExternalLearner,
  dbCreateLocalPublishedSnapshot,
  dbEnrolIdentity,
  dbGetCourseBuilder,
  dbGetLearnerDetail,
  dbGetPreviewCourse,
  dbGetPreviewLesson,
  dbSimulateProgress,
  dbStartRecertification,
  dbUpdateCourse,
} from "./services/database";
import { AcademyServiceError } from "./services/helpers";

const ORG_A = "11111111-1111-4111-8111-111111111111";
const ACTOR = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01";
const OTHER_COURSE = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02";
const SEED_COURSE = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01";

const enabled = process.env.ACADEMY_LOCAL_DATABASE === "1" && Boolean(process.env.ACADEMY_DATABASE_URL);

async function insertSyntheticDriver(id: string, name: string) {
  await withAcademyClient(async (client) => {
    await client.query(
      `insert into public.drivers (id, organization_id, first_name, last_name, name)
       values ($1, $2, $3, $4, $5)`,
      [id, ORG_A, name, "Synthetic", `${name} Synthetic`]
    );
  });
}

describe("Academy Phase 2B owner acceptance journey", { skip: !enabled }, () => {
  before(() => {
    process.env.ACADEMY_LOCAL_DEV = "1";
    process.env.ACADEMY_LOCAL_SIMULATION = "1";
  });

  after(async () => {
    await closeAcademyPostgresPool();
  });

  it("runs the synthetic local journey for scenarios 1-19 and 21-23", async () => {
    const created = await dbCreateCourse(ORG_A, ACTOR, { title: "Acceptance journey course" });
    assert.ok(created.course.id);
    console.log("SCENARIO 1 PASSED BY EXECUTION create course", created.course.id);

    const withModule = await dbAddModule(ORG_A, ACTOR, created.course.id, { title: "Arrival", summary: "Pickup" });
    const moduleId = withModule.modules[0]?.id;
    assert.ok(moduleId);
    await dbAddLesson(ORG_A, ACTOR, created.course.id, moduleId, { title: "Greeting", template: "text", statement: "Hello." });
    await dbAddLesson(ORG_A, ACTOR, created.course.id, moduleId, { title: "Luggage", template: "text", statement: "Assist." });
    await dbAddLesson(ORG_A, ACTOR, created.course.id, moduleId, { title: "Departure", template: "text", statement: "Close." });
    const builder = await dbGetCourseBuilder(ORG_A, ACTOR, created.course.id);
    assert.equal(builder.modules[0]?.lessons.length, 3);
    console.log("SCENARIO 2 PASSED BY EXECUTION create modules and lessons");

    const published = await dbCreateLocalPublishedSnapshot(ORG_A, ACTOR, created.course.id);
    const originalVersionId = published.course.publishedVersionId;
    assert.ok(originalVersionId);
    console.log("SCENARIO 3 PASSED BY EXECUTION publish initial version", originalVersionId);

    const learner = await dbCreateExternalLearner(ORG_A, ACTOR, { displayName: "Acceptance Learner" });
    assert.equal(learner.kind, "learner");
    process.env.ACADEMY_SIMULATION_LEARNER_ID = learner.id;
    console.log("SCENARIO 4 PASSED BY EXECUTION create external learner", learner.id);

    const enrolment = await dbEnrolIdentity(ORG_A, ACTOR, { courseId: created.course.id, learnerId: learner.id });
    assert.equal(enrolment.courseVersionId, originalVersionId);
    assert.equal(enrolment.learnerId, learner.id);
    console.log("SCENARIO 5 PASSED BY EXECUTION assign learner", enrolment.id);

    const originalSnapshot = await getAcademyCommandRepository().readSnapshot(academyCommandContext(ORG_A, ACTOR));
    const originalLessons = originalSnapshot.lessons
      .filter((item) => item.courseVersionId === originalVersionId)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    assert.equal(originalLessons.length, 3);
    await dbSimulateProgress(ORG_A, ACTOR, { enrolmentId: enrolment.id, lessonId: originalLessons[0]!.id, action: "open" });
    await dbSimulateProgress(ORG_A, ACTOR, { enrolmentId: enrolment.id, lessonId: originalLessons[0]!.id, action: "complete" });
    await dbSimulateProgress(ORG_A, ACTOR, { enrolmentId: enrolment.id, lessonId: originalLessons[1]!.id, action: "open" });
    await dbSimulateProgress(ORG_A, ACTOR, { enrolmentId: enrolment.id, lessonId: originalLessons[1]!.id, action: "complete" });
    const afterLessons = await dbGetLearnerDetail(ORG_A, ACTOR, learner.id);
    const inProgress = afterLessons.enrolments.find((item) => item.id === enrolment.id);
    assert.equal(inProgress?.status, "active");
    assert.equal(inProgress?.progressPercent, 67);
    console.log("SCENARIO 6 PASSED BY EXECUTION start course and complete several lessons");

    await closeAcademyPostgresPool();
    const restarted = await dbGetLearnerDetail(ORG_A, ACTOR, learner.id);
    const persisted = restarted.enrolments.find((item) => item.id === enrolment.id);
    assert.equal(persisted?.progressPercent, 67);
    assert.equal(persisted?.courseVersionId, originalVersionId);
    console.log("SCENARIO 7 PARTIALLY VERIFIED pool recreation only; application restart and authenticated browser refresh are separate");
    console.log("SCENARIO 8 PARTIALLY VERIFIED saved progress remains after pool recreation");

    await dbUpdateCourse(ORG_A, ACTOR, created.course.id, { title: "Acceptance journey course v2" });
    const republished = await dbCreateLocalPublishedSnapshot(ORG_A, ACTOR, created.course.id);
    const newVersionId = republished.course.publishedVersionId;
    assert.ok(newVersionId);
    assert.notEqual(newVersionId, originalVersionId);
    console.log("SCENARIO 9 PASSED BY EXECUTION publish newer version", newVersionId);

    const pinned = await dbGetLearnerDetail(ORG_A, ACTOR, learner.id);
    assert.equal(pinned.enrolments.find((item) => item.id === enrolment.id)?.courseVersionId, originalVersionId);
    console.log("SCENARIO 10 PASSED BY EXECUTION existing learner remains on original version");

    const newerLearner = await dbCreateExternalLearner(ORG_A, ACTOR, { displayName: "Newer Version Learner" });
    const newerEnrolment = await dbEnrolIdentity(ORG_A, ACTOR, { courseId: created.course.id, learnerId: newerLearner.id });
    assert.equal(newerEnrolment.courseVersionId, newVersionId);
    console.log("SCENARIO 11 PASSED BY EXECUTION new learner receives new published version");

    const driverId = randomUUID();
    await insertSyntheticDriver(driverId, "Linked");
    const converted = await dbConvertLearnerToDriver(ORG_A, ACTOR, learner.id, driverId);
    assert.equal(converted.linkedDriverId, driverId);
    console.log("SCENARIO 12 PASSED BY EXECUTION convert learner to linked VL driver");

    const afterConvert = await dbGetLearnerDetail(ORG_A, ACTOR, learner.id);
    const historical = afterConvert.enrolments.find((item) => item.id === enrolment.id);
    assert.equal(historical?.progressPercent, 67);
    assert.equal(historical?.courseVersionId, originalVersionId);
    console.log("SCENARIO 13 PASSED BY EXECUTION existing progress preserved after conversion");

    await dbSimulateProgress(ORG_A, ACTOR, { enrolmentId: enrolment.id, lessonId: originalLessons[2]!.id, action: "open" });
    await dbSimulateProgress(ORG_A, ACTOR, { enrolmentId: enrolment.id, lessonId: originalLessons[2]!.id, action: "complete" });
    const completedDetail = await dbGetLearnerDetail(ORG_A, ACTOR, learner.id);
    const completed = completedDetail.enrolments.find((item) => item.id === enrolment.id);
    assert.equal(completed?.status, "completed");
    assert.equal(completed?.progressPercent, 100);
    console.log("SCENARIO 14 PASSED BY EXECUTION continue and complete original enrolment");

    await assert.rejects(
      () => dbSimulateProgress(ORG_A, ACTOR, { enrolmentId: enrolment.id, lessonId: originalLessons[0]!.id, action: "open" }),
      (error: unknown) => error instanceof AcademyServiceError && error.status === 409
    );
    const frozen = await dbGetLearnerDetail(ORG_A, ACTOR, learner.id);
    assert.equal(frozen.enrolments.find((item) => item.id === enrolment.id)?.progressPercent, 100);
    console.log("SCENARIO 15 PASSED BY EXECUTION completed progress cannot be rewritten");

    const cycle = await dbStartRecertification(ORG_A, ACTOR, { courseId: created.course.id, driverId });
    assert.equal(cycle.cycleNumber, 2);
    assert.equal(cycle.courseVersionId, newVersionId);
    assert.equal(cycle.driverId, driverId);
    console.log("SCENARIO 16 PASSED BY EXECUTION start recertification cycle", cycle.id);

    const afterRecert = await dbGetLearnerDetail(ORG_A, ACTOR, driverId);
    const previous = afterRecert.enrolments.find((item) => item.id === enrolment.id);
    assert.equal(previous?.status, "completed");
    assert.equal(previous?.progressPercent, 100);
    assert.equal(previous?.courseVersionId, originalVersionId);
    console.log("SCENARIO 17 PASSED BY EXECUTION previous completion history remains intact");

    const fresh = afterRecert.enrolments.find((item) => item.id === cycle.id);
    assert.equal(fresh?.status, "active");
    assert.equal(fresh?.progressPercent, 0);
    const freshSnapshot = await getAcademyCommandRepository().readSnapshot(academyCommandContext(ORG_A, ACTOR));
    assert.equal(freshSnapshot.progress.filter((item) => item.enrolmentId === cycle.id).length, 0);
    console.log("SCENARIO 18 PASSED BY EXECUTION new cycle starts with fresh progress");

    await assert.rejects(() => dbGetCourseBuilder(ORG_A, ACTOR, OTHER_COURSE), (error: unknown) => {
      return error instanceof AcademyServiceError && error.status === 404;
    });
    console.log("SCENARIO 19 PASSED BY EXECUTION cross-organization access rejected");

    const concurrentDriver = randomUUID();
    await insertSyntheticDriver(concurrentDriver, "Concurrent");
    const concurrent = await Promise.allSettled([
      dbEnrolIdentity(ORG_A, ACTOR, { courseId: created.course.id, driverId: concurrentDriver }),
      dbEnrolIdentity(ORG_A, ACTOR, { courseId: created.course.id, driverId: concurrentDriver }),
    ]);
    assert.equal(concurrent.filter((item) => item.status === "fulfilled").length, 1);
    assert.equal(concurrent.filter((item) => item.status === "rejected").length, 1);
    console.log("SCENARIO 21 PASSED BY EXECUTION simultaneous requests cannot duplicate enrolments");

    const beforeFail = await getAcademyCommandRepository().readSnapshot(academyCommandContext(ORG_A, ACTOR));
    await assert.rejects(
      () => dbEnrolIdentity(ORG_A, ACTOR, { courseId: SEED_COURSE, driverId: "33333333-3333-4333-8333-333333333331" }),
      (error: unknown) => error instanceof AcademyServiceError
    );
    const afterFail = await getAcademyCommandRepository().readSnapshot(academyCommandContext(ORG_A, ACTOR));
    assert.equal(afterFail.enrolments.length, beforeFail.enrolments.length);
    console.log("SCENARIO 22 PASSED BY EXECUTION failed database write does not create false success");

    const progressBeforePreview = afterFail.progress.length;
    await dbGetPreviewCourse(ORG_A, ACTOR, created.course.id);
    const previewLesson = afterFail.lessons.find((item) => item.courseVersionId === newVersionId);
    assert.ok(previewLesson);
    await dbGetPreviewLesson(ORG_A, ACTOR, created.course.id, previewLesson.id);
    const afterPreview = await getAcademyCommandRepository().readSnapshot(academyCommandContext(ORG_A, ACTOR));
    assert.equal(afterPreview.progress.length, progressBeforePreview);
    console.log("SCENARIO 23 PASSED BY EXECUTION content preview does not award learner credit");
  });
});
