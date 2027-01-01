import { createDemoAcademySnapshot, DEMO_COURSE_ID } from "../content/demo-course";
import { FOUNDATION_COURSE_CODE, foundationPackage } from "../content/foundation";
import { PREPARED_LESSONS } from "../content/prepared-lessons";
import type { AcademyStoreSnapshot } from "../domain";
import { createMemoryAcademyRepository } from "../repository/memory";
import { setAcademyRepositoryForTests } from "../repository";

/** Mirrors the empty Foundation draft: same code, 12 numbered modules and one photograph. */
export function foundationFixture() {
  const s: AcademyStoreSnapshot = createDemoAcademySnapshot();
  const course = s.courses.find((c) => c.id === DEMO_COURSE_ID)!;
  const version = s.versions.find((v) => v.courseId === course.id)!;
  const mediaId = PREPARED_LESSONS["foundation-1-1"].mediaId;
  Object.assign(version, { status: "draft", publishedAt: null, contentHash: null, title: "Vantage Lane Chauffeur Foundation", coverMediaId: mediaId, estimatedDurationMinutes: 60 });
  Object.assign(course, { code: FOUNDATION_COURSE_CODE, status: "draft", currentDraftVersionId: version.id, currentPublishedVersionId: null });
  s.courses = [course];
  s.versions = [version];
  s.media = [{ ...s.media[0], id: mediaId }];
  s.lessons = [];
  s.enrolments = [];
  s.progress = [];
  s.audit = [];
  s.modules = foundationPackage().modules.map((m, i) => ({ id: `mod-${i + 1}`, courseVersionId: version.id, title: `${String(i + 1).padStart(2, "0")} ${m.title}`, summary: m.replacesSummary ?? "Original", sortOrder: i + 1 }));
  const repo = createMemoryAcademyRepository({ persist: false });
  repo.write(s);
  setAcademyRepositoryForTests(repo);
  return { repo, courseId: course.id, mediaId, ctx: { organizationId: "org", actorUserId: "admin" } };
}
