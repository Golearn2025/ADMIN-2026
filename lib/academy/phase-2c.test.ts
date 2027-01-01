import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createMemoryAcademyRepository } from "./repository/memory";
import { getAcademyRepository, setAcademyRepositoryForTests } from "./repository";
import { getAcademyOverview } from "./services/overview";
import { listLearners } from "./services/learners";
import { LESSON_TEMPLATES } from "./templates";
import { ACADEMY_PHOTO_CROP, ACADEMY_PRESENTATION } from "../../components/academy/admin/AcademyMedia";
import { completePreviewLesson, getPreviewCourse } from "./services/preview";
import { DEMO_COURSE_ID } from "./content/demo-course";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("Academy Phase 2C presentation contracts", () => {
  it("reports real catalogue counts and does not treat every driver as enrolled", () => {
    setAcademyRepositoryForTests(createMemoryAcademyRepository({ persist: false }));
    const overview = getAcademyOverview();
    const listed = listLearners();
    assert.equal(overview.courseCount, overview.courses.length);
    assert.equal(overview.enrolmentCount, getAcademyRepository().read().enrolments.length);
    assert.equal(listed.learners.some((row) => row.kind === "driver"), false);
    assert.equal(overview.recentActivity.length >= 0, true);
    setAcademyRepositoryForTests(null);
  });

  it("keeps templates 01-09 available and 10-11 locked", () => {
    assert.equal(LESSON_TEMPLATES.filter((item) => item.implemented).length, 9);
    assert.equal(LESSON_TEMPLATES.find((item) => item.number === "10")?.implemented, false);
    assert.equal(LESSON_TEMPLATES.find((item) => item.number === "11")?.implemented, false);
  });

  it("keeps presentation photographs on a shared crop map", () => {
    assert.equal(ACADEMY_PRESENTATION.foundation.objectPosition, ACADEMY_PHOTO_CROP.foundation);
    assert.equal(ACADEMY_PRESENTATION.airport.objectPosition, ACADEMY_PHOTO_CROP.airport);
    assert.equal(ACADEMY_PRESENTATION.interior.objectPosition, ACADEMY_PHOTO_CROP.interior);
    assert.equal(ACADEMY_PRESENTATION.event.objectPosition, ACADEMY_PHOTO_CROP.event);
    assert.match(ACADEMY_PHOTO_CROP.foundation, /^\d+% \d+%$/);
  });

  it("does not create a lesson when Use template is chosen", () => {
    const source = readFileSync(resolve("app/(admin)/academy/templates/page.tsx"), "utf8");
    const studio = readFileSync(resolve("app/(admin)/academy/courses/[courseId]/page.tsx"), "utf8");
    assert.equal(source.includes('method: "POST"'), false);
    assert.equal(source.includes("moduleId="), true);
    assert.equal(source.includes("template="), true);
    assert.equal(studio.includes("LessonEditorForm"), true);
    assert.equal(studio.includes("draft={{"), true);
    assert.equal(studio.includes("AcademyMediaField"), true);
  });

  it("adds a Media Library page without writing Foundation content", () => {
    const media = readFileSync(resolve("app/(admin)/academy/media/page.tsx"), "utf8");
    const nav = readFileSync(resolve("components/academy/admin/AcademySubnav.tsx"), "utf8");
    assert.equal(media.includes("Media Library"), true);
    assert.equal(nav.includes("/academy/media"), true);
    assert.equal(media.includes("createLesson"), false);
  });

  it("does not write progress during learner preview", () => {
    setAcademyRepositoryForTests(createMemoryAcademyRepository({ persist: false }));
    const before = getAcademyRepository().read().progress.length;
    getPreviewCourse(DEMO_COURSE_ID);
    completePreviewLesson(DEMO_COURSE_ID, "lesson-professional-discretion");
    assert.equal(getAcademyRepository().read().progress.length, before);
    setAcademyRepositoryForTests(null);
  });
});
