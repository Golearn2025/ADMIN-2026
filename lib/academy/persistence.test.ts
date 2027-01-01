import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { randomUUID } from "node:crypto";
import { academyCommandContext, getAcademyCommandRepository } from "./runtime";
import { closeAcademyPostgresPool, withAcademyClient } from "./repository/postgres-pool";
import {
  dbConvertLearnerToDriver,
  dbCreateCourse,
  dbCreateExternalLearner,
  dbCreateLocalPublishedSnapshot,
  dbEnrolIdentity,
  dbGetCourseBuilder,
  dbGetLearnerDetail,
  dbListLearners,
  dbSimulateProgress,
  dbStartRecertification,
  dbUpdateCourse,
} from "./services/database";
import { AcademyServiceError } from "./services/helpers";

const ORG_A = "11111111-1111-4111-8111-111111111111";
const ORG_B = "22222222-2222-4222-8222-222222222222";
const ACTOR = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01";
const OTHER_DRIVER = "44444444-4444-4444-8444-444444444441";
const SIM_LEARNER = "ffffffff-ffff-4fff-8fff-fffffffffff2";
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

async function insertSyntheticLearner(id: string, displayName: string) {
  await withAcademyClient(async (client) => {
    await client.query(
      `insert into public.academy_learners (id, organization_id, display_name, status)
       values ($1, $2, $3, 'active')`,
      [id, ORG_A, displayName]
    );
  });
}

describe("Academy local database persistence", { skip: !enabled }, () => {
  before(() => {
    process.env.ACADEMY_LOCAL_DEV = "1";
    process.env.ACADEMY_SIMULATION_LEARNER_ID = SIM_LEARNER;
  });

  after(async () => {
    await closeAcademyPostgresPool();
  });

  it("lists only the authorised organisation and hides the other organisation course", async () => {
    const listed = await dbListLearners(ORG_A, ACTOR);
    assert.equal(listed.learners.some((row) => row.displayName === "Ada Cole"), false);
    assert.equal(listed.learners.some((row) => row.displayName === "External Learner One"), true);
    assert.equal(listed.learners.some((row) => row.displayName === "Other Org Learner"), false);
    const drivers = await dbListLearners(ORG_A, ACTOR, { kind: "driver" });
    assert.equal(drivers.learners.some((row) => row.displayName === "Ada Cole"), true);
    await assert.rejects(() => dbGetCourseBuilder(ORG_A, ACTOR, OTHER_COURSE), (error: unknown) => {
      return error instanceof AcademyServiceError && error.status === 404;
    });
    await assert.rejects(() => dbGetLearnerDetail(ORG_A, ACTOR, OTHER_DRIVER), (error: unknown) => {
      return error instanceof AcademyServiceError && error.status === 404;
    });
  });

  it("creates a draft course, publishes a version, and keeps existing enrolments pinned", async () => {
    const created = await dbCreateCourse(ORG_A, ACTOR, { title: "Pinned version course" });
    const withLesson = await dbGetCourseBuilder(ORG_A, ACTOR, created.course.id);
    assert.equal(withLesson.modules.length, 0);
    const { dbAddModule, dbAddLesson } = await import("./services/database");
    const moduleAdded = await dbAddModule(ORG_A, ACTOR, created.course.id, { title: "Arrival", summary: "Pickup" });
    const moduleId = moduleAdded.modules[0]?.id;
    assert.ok(moduleId);
    await dbAddLesson(ORG_A, ACTOR, created.course.id, moduleId, { title: "Greeting", template: "text", statement: "Hello." });
    const published = await dbCreateLocalPublishedSnapshot(ORG_A, ACTOR, created.course.id);
    const publishedId = published.course.publishedVersionId;
    assert.ok(publishedId);
    const pinDriver = randomUUID();
    await insertSyntheticDriver(pinDriver, "Pin");
    const enrolment = await dbEnrolIdentity(ORG_A, ACTOR, { courseId: created.course.id, driverId: pinDriver });
    assert.equal(enrolment.courseVersionId, publishedId);
    await dbUpdateCourse(ORG_A, ACTOR, created.course.id, { title: "Draft after publish" });
    const republished = await dbCreateLocalPublishedSnapshot(ORG_A, ACTOR, created.course.id);
    assert.notEqual(republished.course.publishedVersionId, publishedId);
    const detail = await dbGetLearnerDetail(ORG_A, ACTOR, pinDriver);
    const kept = detail.enrolments.find((item) => item.id === enrolment.id);
    assert.equal(kept?.courseVersionId, publishedId);
    const pinLearner = randomUUID();
    await insertSyntheticLearner(pinLearner, "Pin learner");
    const next = await dbEnrolIdentity(ORG_A, ACTOR, { courseId: created.course.id, learnerId: pinLearner });
    assert.equal(next.courseVersionId, republished.course.publishedVersionId);
  });

  it("converts a learner without rewriting historical learner enrolments", async () => {
    const created = await dbCreateExternalLearner(ORG_A, ACTOR, { displayName: "Convert Me" });
    const course = await dbCreateCourse(ORG_A, ACTOR, { title: "Conversion course" });
    const { dbAddModule, dbAddLesson } = await import("./services/database");
    const moduleAdded = await dbAddModule(ORG_A, ACTOR, course.course.id, { title: "Arrival", summary: "Pickup" });
    await dbAddLesson(ORG_A, ACTOR, course.course.id, moduleAdded.modules[0]!.id, {
      title: "Greeting",
      template: "text",
      statement: "Hello.",
    });
    await dbCreateLocalPublishedSnapshot(ORG_A, ACTOR, course.course.id);
    const historical = await dbEnrolIdentity(ORG_A, ACTOR, { courseId: course.course.id, learnerId: created.id });
    const convertDriver = randomUUID();
    await insertSyntheticDriver(convertDriver, "Convert");
    const converted = await dbConvertLearnerToDriver(ORG_A, ACTOR, created.id, convertDriver);
    assert.equal(converted.linkedDriverId, convertDriver);
    const after = await dbGetLearnerDetail(ORG_A, ACTOR, created.id);
    assert.equal(after.enrolments.some((item) => item.id === historical.id), true);
    await assert.rejects(
      () => dbEnrolIdentity(ORG_A, ACTOR, { courseId: course.course.id, learnerId: created.id }),
      (error: unknown) => error instanceof AcademyServiceError
    );
    await assert.rejects(
      () => dbEnrolIdentity(ORG_A, ACTOR, { courseId: course.course.id, driverId: convertDriver }),
      (error: unknown) => error instanceof AcademyServiceError && error.status === 409
    );
    const nextCourse = await dbCreateCourse(ORG_A, ACTOR, { title: "Post conversion course" });
    const nextModule = await dbAddModule(ORG_A, ACTOR, nextCourse.course.id, { title: "Arrival", summary: "Pickup" });
    await dbAddLesson(ORG_A, ACTOR, nextCourse.course.id, nextModule.modules[0]!.id, {
      title: "Greeting",
      template: "text",
      statement: "Hello.",
    });
    await dbCreateLocalPublishedSnapshot(ORG_A, ACTOR, nextCourse.course.id);
    const driverEnrolment = await dbEnrolIdentity(ORG_A, ACTOR, {
      courseId: nextCourse.course.id,
      driverId: convertDriver,
    });
    assert.equal(driverEnrolment.driverId, convertDriver);
    assert.equal(driverEnrolment.learnerId, null);
  });

  it("starts a recertification cycle on the current published version without resetting history", async () => {
    const course = await dbCreateCourse(ORG_A, ACTOR, { title: "Recertification course" });
    const { dbAddModule, dbAddLesson } = await import("./services/database");
    const moduleAdded = await dbAddModule(ORG_A, ACTOR, course.course.id, { title: "Arrival", summary: "Pickup" });
    await dbAddLesson(ORG_A, ACTOR, course.course.id, moduleAdded.modules[0]!.id, {
      title: "Greeting",
      template: "text",
      statement: "Hello.",
    });
    const published = await dbCreateLocalPublishedSnapshot(ORG_A, ACTOR, course.course.id);
    const recertLearner = randomUUID();
    await insertSyntheticLearner(recertLearner, "Recert learner");
    const first = await dbEnrolIdentity(ORG_A, ACTOR, {
      courseId: course.course.id,
      learnerId: recertLearner,
    });
    const repo = getAcademyCommandRepository();
    const ctx = academyCommandContext(ORG_A, ACTOR);
    await repo.updateEnrolmentStatus(ctx, first.id, "completed", new Date().toISOString(), {
      action: "enrolment.complete",
      objectType: "enrolment",
      objectId: first.id,
    });
    await dbUpdateCourse(ORG_A, ACTOR, course.course.id, { title: "Recertification v2" });
    const secondPublish = await dbCreateLocalPublishedSnapshot(ORG_A, ACTOR, course.course.id);
    const cycle = await dbStartRecertification(ORG_A, ACTOR, { courseId: course.course.id, learnerId: recertLearner });
    assert.equal(cycle.cycleNumber, 2);
    assert.equal(cycle.courseVersionId, secondPublish.course.publishedVersionId);
    const detail = await dbGetLearnerDetail(ORG_A, ACTOR, recertLearner);
    const original = detail.enrolments.find((item) => item.id === first.id);
    assert.equal(original?.status, "completed");
    assert.equal(original?.courseVersionId, published.course.publishedVersionId);
  });

  it("rejects concurrent duplicate open enrolments", async () => {
    const course = await dbCreateCourse(ORG_A, ACTOR, { title: "Concurrent course" });
    const { dbAddModule, dbAddLesson } = await import("./services/database");
    const moduleAdded = await dbAddModule(ORG_A, ACTOR, course.course.id, { title: "Arrival", summary: "Pickup" });
    await dbAddLesson(ORG_A, ACTOR, course.course.id, moduleAdded.modules[0]!.id, {
      title: "Greeting",
      template: "text",
      statement: "Hello.",
    });
    await dbCreateLocalPublishedSnapshot(ORG_A, ACTOR, course.course.id);
    const driver = randomUUID();
    await insertSyntheticDriver(driver, "Concurrent");
    const results = await Promise.allSettled([
      dbEnrolIdentity(ORG_A, ACTOR, { courseId: course.course.id, driverId: driver }),
      dbEnrolIdentity(ORG_A, ACTOR, { courseId: course.course.id, driverId: driver }),
    ]);
    const fulfilled = results.filter((item) => item.status === "fulfilled");
    const rejected = results.filter((item) => item.status === "rejected");
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
  });

  it("persists simulation progress only for the designated learner and freezes completed progress", async () => {
    process.env.ACADEMY_LOCAL_SIMULATION = "1";
    const course = await dbCreateCourse(ORG_A, ACTOR, { title: "Simulation course" });
    const { dbAddModule, dbAddLesson } = await import("./services/database");
    const moduleAdded = await dbAddModule(ORG_A, ACTOR, course.course.id, { title: "Arrival", summary: "Pickup" });
    await dbAddLesson(ORG_A, ACTOR, course.course.id, moduleAdded.modules[0]!.id, {
      title: "Greeting",
      template: "text",
      statement: "Hello.",
    });
    await dbCreateLocalPublishedSnapshot(ORG_A, ACTOR, course.course.id);
    const simLearner = randomUUID();
    await insertSyntheticLearner(simLearner, "Simulation learner");
    process.env.ACADEMY_SIMULATION_LEARNER_ID = simLearner;
    const enrolment = await dbEnrolIdentity(ORG_A, ACTOR, { courseId: course.course.id, learnerId: simLearner });
    const snapshot = await getAcademyCommandRepository().readSnapshot(academyCommandContext(ORG_A, ACTOR));
    const lesson = snapshot.lessons.find((item) => item.courseVersionId === enrolment.courseVersionId);
    assert.ok(lesson);
    await dbSimulateProgress(ORG_A, ACTOR, { enrolmentId: enrolment.id, lessonId: lesson.id, action: "complete" });
    const after = await dbGetLearnerDetail(ORG_A, ACTOR, simLearner);
    const completed = after.enrolments.find((item) => item.id === enrolment.id);
    assert.equal(completed?.status, "completed");
    await assert.rejects(
      () => dbSimulateProgress(ORG_A, ACTOR, { enrolmentId: enrolment.id, lessonId: lesson.id, action: "open" }),
      (error: unknown) => error instanceof AcademyServiceError && error.status === 409
    );
    const otherDriver = randomUUID();
    await insertSyntheticDriver(otherDriver, "Other");
    const other = await dbEnrolIdentity(ORG_A, ACTOR, { courseId: course.course.id, driverId: otherDriver });
    await assert.rejects(
      () => dbSimulateProgress(ORG_A, ACTOR, { enrolmentId: other.id, lessonId: lesson.id, action: "open" }),
      (error: unknown) => error instanceof AcademyServiceError && (error.status === 403 || error.status === 404)
    );
  });

  it("does not award preview credit or fall back to fixtures after a failed write", async () => {
    const { dbGetPreviewCourse, dbGetPreviewLesson } = await import("./services/database");
    const before = await getAcademyCommandRepository().readSnapshot(academyCommandContext(ORG_A, ACTOR));
    await dbGetPreviewCourse(ORG_A, ACTOR, SEED_COURSE);
    const seedLesson = before.lessons.find((item) => item.courseVersionId === before.courses.find((course) => course.id === SEED_COURSE)?.currentDraftVersionId);
    if (seedLesson) await dbGetPreviewLesson(ORG_A, ACTOR, SEED_COURSE, seedLesson.id);
    const afterPreview = await getAcademyCommandRepository().readSnapshot(academyCommandContext(ORG_A, ACTOR));
    assert.equal(afterPreview.progress.length, before.progress.length);
    await assert.rejects(
      () => dbEnrolIdentity(ORG_A, ACTOR, { courseId: SEED_COURSE, driverId: "33333333-3333-4333-8333-333333333331" }),
      (error: unknown) => error instanceof AcademyServiceError
    );
    const afterFailed = await getAcademyCommandRepository().readSnapshot(academyCommandContext(ORG_A, ACTOR));
    assert.equal(
      afterFailed.enrolments.some((item) => item.courseId === SEED_COURSE && item.driverId === "33333333-3333-4333-8333-333333333331"),
      false
    );
    assert.equal(afterFailed.learners?.some((item) => item.id.startsWith("learner-")), false);
  });

  it("keeps organisation writes isolated and does not mix fixture identities", async () => {
    const created = await dbCreateCourse(ORG_B, ACTOR, { title: "Org B only course" });
    assert.equal(created.course.id.startsWith("course-"), false);
    const orgA = await dbGetCourseBuilder(ORG_A, ACTOR, SEED_COURSE);
    assert.notEqual(orgA.course.id, created.course.id);
    await assert.rejects(() => dbGetCourseBuilder(ORG_A, ACTOR, created.course.id), (error: unknown) => {
      return error instanceof AcademyServiceError && error.status === 404;
    });
    const listed = await dbListLearners(ORG_A, ACTOR);
    assert.equal(listed.learners.some((row) => row.id.startsWith("learner-")), false);
  });
});
