import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, it } from "node:test";
import { evaluatePractice } from "./assessment";
import { DEMO_COURSE_ID } from "./content/demo-course";
import { isAcademyLocalEnabled, shouldPersistAcademyFixtures } from "./gate";
import { resolveOptionalMedia } from "./media";
import { readFileSync } from "node:fs";
import { calculateCourseProgress } from "./progress";
import { createMemoryAcademyRepository } from "./repository/memory";
import { getAcademyRepository, setAcademyRepositoryForTests } from "./repository";
import {
  addLesson,
  addModule,
  createCourse,
  createLocalPublishedSnapshot,
  duplicateCourse,
  duplicateLesson,
  getCourseBuilder,
  removeDraftLesson,
  reorderModules,
  updateCourse,
  updateModule,
} from "./services/courses";
import { getLessonBuilder, updateLesson } from "./services/lessons";
import { completePlayerLesson, getPlayerCourse, getPlayerLesson, submitPlayerAnswer } from "./services/player";
import { validateCourseWrite } from "./validation/course";
import { validateLessonWrite } from "./validation/lesson";

describe("Academy Phase 1B foundation", () => {
  beforeEach(() => {
    setAcademyRepositoryForTests(createMemoryAcademyRepository({ persist: false }));
  });

  it("validates course writes on the server contract", () => {
    const invalid = validateCourseWrite({ title: "A" });
    assert.equal(invalid.ok, false);
    const valid = validateCourseWrite({
      title: "Vantage Lane Chauffeur Foundation",
      description: "Local course",
      category: "Foundation",
      audience: "vl_chauffeur",
      estimatedDurationMinutes: 20,
      required: true,
      language: "en-GB",
    });
    assert.equal(valid.ok, true);
  });

  it("keeps optional media independent and falls back when a reference is missing", () => {
    const missing = resolveOptionalMedia("missing-media", []);
    assert.equal(missing?.missing, true);
    const none = resolveOptionalMedia(null, []);
    assert.equal(none, null);
  });

  it("calculates progress from completed lessons only", () => {
    const progress = calculateCourseProgress(
      [
        { id: "a" },
        { id: "b" },
      ] as never,
      [{ lessonId: "a", status: "completed" }] as never
    );
    assert.equal(progress.completed, 1);
    assert.equal(progress.total, 2);
    assert.equal(progress.percent, 50);
  });

  it("returns educational feedback from structured practice data", () => {
    const builder = getLessonBuilder("lesson-no-direct-bookings");
    const practice = builder.lesson.content.practice;
    assert.ok(practice);
    const correct = evaluatePractice(practice, "request_through_vl");
    assert.equal(correct.correct, true);
    const review = evaluatePractice(practice, "give_card");
    assert.equal(review.correct, false);
    assert.equal(review.approvedReply, "You can request me through Vantage Lane.");
  });

  it("lets Admin edit a lesson and immediately serve the chauffeur preview", () => {
    updateLesson(
      "lesson-professional-discretion",
      {
        title: "Professional discretion",
        statement: "Updated local statement for preview.",
        body: "Updated local body.",
      },
      "test-admin"
    );
    const preview = getPlayerLesson(DEMO_COURSE_ID, "lesson-professional-discretion");
    assert.equal(preview.statement, "Updated local statement for preview.");
    assert.equal(preview.body, "Updated local body.");
  });

  it("requires required checklist items before a checklist lesson can complete", () => {
    assert.throws(() => completePlayerLesson(DEMO_COURSE_ID, "lesson-vehicle-presentation-checklist"));
    assert.throws(() =>
      completePlayerLesson(DEMO_COURSE_ID, "lesson-vehicle-presentation-checklist", ["cabin-ready"])
    );
    const lesson = getPlayerLesson(DEMO_COURSE_ID, "lesson-vehicle-presentation-checklist");
    const required = (lesson.checklist?.items ?? []).filter((item) => item.required).map((item) => item.id);
    const after = completePlayerLesson(DEMO_COURSE_ID, "lesson-vehicle-presentation-checklist", required);
    assert.equal(after.progress.completed >= 1, true);
    const again = completePlayerLesson(DEMO_COURSE_ID, "lesson-vehicle-presentation-checklist", required);
    assert.equal(again.progress.completed, after.progress.completed);
  });

  it("requires a correct retry before progress is recorded", () => {
    const before = getPlayerLesson(DEMO_COURSE_ID, "lesson-no-direct-bookings");
    assert.equal(before.progress.completed, 0);
    const review = submitPlayerAnswer(DEMO_COURSE_ID, "lesson-no-direct-bookings", "give_card");
    assert.equal(review.correct, false);
    assert.throws(() => completePlayerLesson(DEMO_COURSE_ID, "lesson-no-direct-bookings"));
    const feedback = submitPlayerAnswer(DEMO_COURSE_ID, "lesson-no-direct-bookings", "request_through_vl");
    assert.equal(feedback.correct, true);
    const after = completePlayerLesson(DEMO_COURSE_ID, "lesson-no-direct-bookings");
    assert.equal(after.progress.completed, 1);
    const again = completePlayerLesson(DEMO_COURSE_ID, "lesson-no-direct-bookings");
    assert.equal(again.progress.completed, 1);
  });

  it("updates course details through the builder service", () => {
    const updated = updateCourse(
      DEMO_COURSE_ID,
      { title: "Vantage Lane Chauffeur Foundation Local" },
      "test-admin"
    );
    assert.equal(updated.course.title, "Vantage Lane Chauffeur Foundation Local");
    const builder = getCourseBuilder(DEMO_COURSE_ID);
    assert.equal(builder.modules[0]?.lessons.length, 8);
    assert.equal(builder.modules[1]?.lessons.length, 4);
  });

  it("accepts the newly implemented lesson templates", () => {
    const result = validateLessonWrite({
      title: "Checklist",
      template: "interactive_checklist",
      minutes: 2,
      statement: "Complete the checks.",
      checklist: {
        items: [
          { id: "a", title: "Cabin", body: "Ready", required: true },
          { id: "b", title: "Route", body: "Confirmed", required: true },
        ],
      },
    });
    assert.equal(result.ok, true);
  });

  it("rejects deferred certification templates", () => {
    const result = validateLessonWrite({
      title: "Final assessment",
      template: "final_assessment",
      minutes: 10,
      statement: "Deferred.",
    });
    assert.equal(result.ok, false);
  });

  it("can add a text lesson to the demonstration module", () => {
    const created = addLesson(
      DEMO_COURSE_ID,
      "module-vip-discretion",
      { title: "Additional local lesson", template: "text", statement: "Stay discreet." },
      "test-admin"
    );
    assert.ok(created.lessonId);
    assert.equal(created.course.modules[0]?.lessons.length, 9);
  });

  it("keeps the local gate function available for navigation and routes", () => {
    assert.equal(typeof isAcademyLocalEnabled(), "boolean");
  });

  it("keeps a local published snapshot historically reproducible", () => {
    const first = createLocalPublishedSnapshot(DEMO_COURSE_ID, "test-admin");
    const firstPublishedId = first.course.publishedVersionId;
    assert.equal(first.course.versionStatus, "draft");
    assert.ok(firstPublishedId);
    const afterFirst = getAcademyRepository().read();
    const published = afterFirst.versions.find((item) => item.id === firstPublishedId);
    assert.equal(published?.status, "published");
    assert.equal(published?.title, "Vantage Lane Chauffeur Foundation");

    const afterEdit = updateCourse(DEMO_COURSE_ID, { title: "Draft after local snapshot" }, "test-admin");
    assert.equal(afterEdit.course.title, "Draft after local snapshot");
    const unchangedPublished = getAcademyRepository()
      .read()
      .versions.find((item) => item.id === firstPublishedId);
    assert.equal(unchangedPublished?.title, "Vantage Lane Chauffeur Foundation");
    assert.equal(unchangedPublished?.status, "published");

    const second = createLocalPublishedSnapshot(DEMO_COURSE_ID, "test-admin");
    assert.notEqual(second.course.publishedVersionId, firstPublishedId);
    const store = getAcademyRepository().read();
    const superseded = store.versions.find((item) => item.id === firstPublishedId);
    const current = store.versions.find((item) => item.id === second.course.publishedVersionId);
    assert.equal(superseded?.status, "superseded");
    assert.equal(superseded?.title, "Vantage Lane Chauffeur Foundation");
    assert.equal(current?.status, "published");
    assert.equal(current?.title, "Draft after local snapshot");
  });
});

describe("Academy Phase 1B.1 course management", () => {
  beforeEach(() => {
    setAcademyRepositoryForTests(createMemoryAcademyRepository({ persist: false }));
  });

  it("creates, duplicates and extends a local course", () => {
    const created = createCourse({ title: "Local service standards" }, "test-admin");
    assert.equal(created.course.title, "Local service standards");
    const withModule = addModule(created.course.id, { title: "Arrival", summary: "Pickup standards" }, "test-admin");
    const moduleId = withModule.modules[0]?.id;
    assert.ok(moduleId);
    const renamed = updateModule(created.course.id, moduleId, { title: "Arrival ritual" }, "test-admin");
    assert.equal(renamed.modules[0]?.title, "Arrival ritual");
    const lesson = addLesson(created.course.id, moduleId, { title: "Greeting", template: "conversation_simulation" }, "test-admin");
    const duplicatedLesson = duplicateLesson(created.course.id, lesson.lessonId, "test-admin");
    assert.equal(duplicatedLesson.course.modules[0]?.lessons.length, 2);
    const removed = removeDraftLesson(created.course.id, duplicatedLesson.lessonId, "test-admin");
    assert.equal(removed.modules[0]?.lessons.length, 1);
    const copy = duplicateCourse(created.course.id, "test-admin");
    assert.notEqual(copy.course.id, created.course.id);
    assert.equal(copy.modules[0]?.lessons.length, 1);
  });

  it("reorders modules on a draft course", () => {
    const builder = getCourseBuilder(DEMO_COURSE_ID);
    const reversed = [...builder.modules].reverse().map((module) => module.id);
    const next = reorderModules(DEMO_COURSE_ID, reversed, "test-admin");
    assert.equal(next.modules[0]?.id, reversed[0]);
  });

  it("serves demonstration lessons for the new templates", () => {
    const conversation = getPlayerLesson(DEMO_COURSE_ID, "lesson-arrival-conversation");
    assert.equal(conversation.template, "conversation_simulation");
    assert.ok((conversation.conversation?.turns.length ?? 0) >= 2);
    const checklist = getPlayerLesson(DEMO_COURSE_ID, "lesson-vehicle-presentation-checklist");
    assert.equal(checklist.checklist?.items.length, 4);
    const timeline = getPlayerLesson(DEMO_COURSE_ID, "lesson-meet-and-greet-timeline");
    assert.equal(timeline.timeline?.steps.length, 4);
    const policy = getPlayerLesson(DEMO_COURSE_ID, "lesson-cabin-conduct-policy");
    assert.equal(policy.policy?.rules.length, 3);
    const course = getPlayerCourse(DEMO_COURSE_ID);
    assert.equal(course.modules.length, 2);
  });
});

describe("Academy local persistence and isolation", () => {
  it("survives a repository restart from local JSON", () => {
    const dataPath = join(mkdtempSync(join(tmpdir(), "academy-persist-")), "academy-local.json");
    const first = createMemoryAcademyRepository({ persist: true, dataPath });
    setAcademyRepositoryForTests(first);
    updateCourse(DEMO_COURSE_ID, { title: "Persisted local title" }, "test-admin");
    const second = createMemoryAcademyRepository({ persist: true, dataPath });
    setAcademyRepositoryForTests(second);
    const builder = getCourseBuilder(DEMO_COURSE_ID);
    assert.equal(builder.course.title, "Persisted local title");
  });

  it("disables Academy fixtures in production even if the local flag is set", () => {
    const env = process.env as Record<string, string | undefined>;
    const previousNode = env.NODE_ENV;
    const previousFlag = env.ACADEMY_LOCAL_DEV;
    env.NODE_ENV = "production";
    env.ACADEMY_LOCAL_DEV = "1";
    assert.equal(isAcademyLocalEnabled(), false);
    assert.equal(shouldPersistAcademyFixtures(), false);
    if (previousNode === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = previousNode;
    if (previousFlag === undefined) delete env.ACADEMY_LOCAL_DEV;
    else env.ACADEMY_LOCAL_DEV = previousFlag;
  });

  it("keeps the public font middleware exception limited to Academy fonts", () => {
    const middleware = readFileSync(join(process.cwd(), "middleware.ts"), "utf8");
    assert.equal(middleware.includes("academy/fonts/[^/]+\\\\.(?:ttf|otf|woff|woff2)"), true);
    assert.equal(middleware.includes("|.*\\\\.(?:ttf|otf|woff|woff2)"), false);
  });
});
