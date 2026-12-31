import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { evaluatePractice } from "./assessment";
import { DEMO_COURSE_ID } from "./content/demo-course";
import { isAcademyLocalEnabled } from "./gate";
import { resolveOptionalMedia } from "./media";
import { calculateCourseProgress } from "./progress";
import { createMemoryAcademyRepository } from "./repository/memory";
import { getAcademyRepository, setAcademyRepositoryForTests } from "./repository";
import { addLesson, createLocalPublishedSnapshot, getCourseBuilder, updateCourse } from "./services/courses";
import { getLessonBuilder, updateLesson } from "./services/lessons";
import { completePlayerLesson, getPlayerLesson, submitPlayerAnswer } from "./services/player";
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

  it("updates local progress after a chauffeur answers and completes a scenario", () => {
    const before = getPlayerLesson(DEMO_COURSE_ID, "lesson-no-direct-bookings");
    assert.equal(before.progress.completed, 0);
    const feedback = submitPlayerAnswer(DEMO_COURSE_ID, "lesson-no-direct-bookings", "request_through_vl");
    assert.equal(feedback.correct, true);
    const after = completePlayerLesson(DEMO_COURSE_ID, "lesson-no-direct-bookings");
    assert.equal(after.progress.completed, 1);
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
  });

  it("rejects unimplemented lesson templates", () => {
    const result = validateLessonWrite({
      title: "Checklist",
      template: "interactive_checklist",
      minutes: 2,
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
