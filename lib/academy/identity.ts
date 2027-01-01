const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string | null | undefined): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export function assertLiveAcademyIdentity(snapshot: {
  media: Array<{ id: string; organizationId: string }>;
  courses: Array<{ id: string; organizationId: string }>;
  versions: Array<{ id: string; courseId: string }>;
  modules: Array<{ id: string; courseVersionId: string }>;
  lessons: Array<{ id: string; moduleId: string; courseVersionId: string }>;
  enrolments: Array<{
    id: string;
    organizationId: string;
    courseId: string;
    courseVersionId: string;
    learnerKey: string;
    driverId?: string | null;
    learnerId?: string | null;
  }>;
  progress: Array<{ id: string; enrolmentId: string; lessonId: string }>;
  audit: Array<{ id: string; objectId: string }>;
}) {
  const ids = [
    ...snapshot.media.flatMap((row) => [row.id, row.organizationId]),
    ...snapshot.courses.flatMap((row) => [row.id, row.organizationId]),
    ...snapshot.versions.flatMap((row) => [row.id, row.courseId]),
    ...snapshot.modules.flatMap((row) => [row.id, row.courseVersionId]),
    ...snapshot.lessons.flatMap((row) => [row.id, row.moduleId, row.courseVersionId]),
    ...snapshot.enrolments.flatMap((row) => [row.id, row.organizationId, row.courseId, row.courseVersionId]),
    ...snapshot.progress.flatMap((row) => [row.id, row.enrolmentId, row.lessonId]),
    ...snapshot.audit.flatMap((row) => [row.id, row.objectId]),
  ];
  const invalid = ids.find((id) => !isUuid(id));
  if (invalid) {
    throw new Error("Academy live persistence requires UUID identities. Local fixture IDs stay on the local repository.");
  }
  for (const enrolment of snapshot.enrolments) {
    const driverId = enrolment.driverId ?? null;
    const learnerId = enrolment.learnerId ?? null;
    if ((driverId && learnerId) || (!driverId && !learnerId)) {
      throw new Error("Academy enrolment must reuse either drivers.id or academy_learners.id.");
    }
    if (driverId && !isUuid(driverId)) {
      throw new Error("Academy driver enrolment must reuse drivers.id.");
    }
    if (learnerId && !isUuid(learnerId)) {
      throw new Error("Academy learner enrolment must use academy_learners.id.");
    }
  }
}
