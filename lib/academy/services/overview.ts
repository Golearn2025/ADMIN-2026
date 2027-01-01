import type { OverviewView } from "../contracts";
import { getAcademyRepository } from "../repository";
import { LESSON_TEMPLATES } from "../templates";
import { toCourseListItem } from "./helpers";
import { recentAcademyActivity } from "./activity";

function enrolledDriverIds(enrolments: Array<{ driverId?: string | null }>) {
  return new Set(enrolments.map((item) => item.driverId).filter((id): id is string => Boolean(id)));
}

export function academyLearnerCount(snapshot: {
  learners?: Array<{ id: string }>;
  enrolments: Array<{ driverId?: string | null; learnerId?: string | null }>;
}) {
  const learners = snapshot.learners ?? [];
  const enrolledDrivers = enrolledDriverIds(snapshot.enrolments);
  return learners.length + enrolledDrivers.size;
}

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
    enrolmentCount: snapshot.enrolments.length,
    learnerCount: academyLearnerCount(snapshot),
    templateImplementedCount: LESSON_TEMPLATES.filter((item) => item.implemented).length,
    templateTotalCount: LESSON_TEMPLATES.length,
    courses,
    deferred: [],
    recentActivity: recentAcademyActivity(snapshot),
  };
}
