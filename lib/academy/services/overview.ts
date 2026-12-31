import type { OverviewView } from "../contracts";
import { getAcademyRepository } from "../repository";
import { LESSON_TEMPLATES } from "../templates";
import { toCourseListItem } from "./helpers";

export function getAcademyOverview(): OverviewView {
  const snapshot = getAcademyRepository().read();
  const courses = snapshot.courses.map((course) => toCourseListItem(snapshot, course));
  return {
    localOnly: true,
    courseCount: courses.length,
    draftCount: courses.filter((course) => course.versionStatus === "draft").length,
    lessonCount: snapshot.lessons.filter((lesson) =>
      snapshot.courses.some((course) => course.currentDraftVersionId === lesson.courseVersionId)
    ).length,
    templateImplementedCount: LESSON_TEMPLATES.filter((item) => item.implemented).length,
    templateTotalCount: LESSON_TEMPLATES.length,
    courses,
    deferred: [
      { id: "learners", title: "Learners", reason: "Enrolment of live chauffeurs waits for database approval." },
      { id: "question-bank", title: "Question Bank", reason: "Prepared as a later Academy catalogue." },
      { id: "assessments", title: "Assessments", reason: "Pass marks remain an open business decision." },
      { id: "certificates", title: "Certificates", reason: "Completion certificates are not issued in Phase 1B." },
      { id: "media", title: "Media Library", reason: "Local media references exist; production storage is deferred." },
      { id: "settings", title: "Settings", reason: "Professional Profile V2 is defined and remains inactive." },
    ],
  };
}
