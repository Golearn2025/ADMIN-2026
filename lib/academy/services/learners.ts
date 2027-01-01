import { createId, nowIso } from "../ids";
import { getAcademyRepository } from "../repository";
import type { EnrolmentRecord, LearnerRecord } from "../domain";
import { AcademyServiceError, enrolmentProgress } from "./helpers";
import type { LearnerDetailView, LearnerListItem } from "./database";

function learnersOf() {
  const snapshot = getAcademyRepository().read();
  return { snapshot, learners: snapshot.learners ?? [], drivers: snapshot.drivers ?? [] };
}

export function listLearners(query?: { q?: string; kind?: string; status?: string; page?: number; pageSize?: number }) {
  const { snapshot, learners, drivers } = learnersOf();
  const q = query?.q?.trim().toLowerCase() ?? "";
  const kind = query?.kind?.trim() ?? "";
  const status = query?.status?.trim() ?? "";
  const enrolledDriverIds = new Set(
    snapshot.enrolments.map((item) => item.driverId).filter((id): id is string => Boolean(id))
  );
  const includeUnenrolledDrivers = kind === "driver";
  let rows: LearnerListItem[] = [
    ...drivers
      .filter((driver) => includeUnenrolledDrivers || enrolledDriverIds.has(driver.id))
      .map((driver) => ({
      id: driver.id,
      kind: "driver" as const,
      displayName: driver.displayName,
      status: "active",
      linkedDriverId: driver.id,
      linkedDriverName: driver.displayName,
      openEnrolments: snapshot.enrolments.filter(
        (item) => item.driverId === driver.id && (item.status === "invited" || item.status === "active")
      ).length,
      completedEnrolments: snapshot.enrolments.filter((item) => item.driverId === driver.id && item.status === "completed")
        .length,
    })),
    ...learners.map((learner) => ({
      id: learner.id,
      kind: "learner" as const,
      displayName: learner.displayName,
      status: learner.status,
      linkedDriverId: learner.linkedDriverId,
      linkedDriverName: drivers.find((item) => item.id === learner.linkedDriverId)?.displayName ?? null,
      openEnrolments: snapshot.enrolments.filter(
        (item) => item.learnerId === learner.id && (item.status === "invited" || item.status === "active")
      ).length,
      completedEnrolments: snapshot.enrolments.filter((item) => item.learnerId === learner.id && item.status === "completed")
        .length,
    })),
  ];
  if (q) rows = rows.filter((row) => row.displayName.toLowerCase().includes(q));
  if (kind === "driver" || kind === "learner") rows = rows.filter((row) => row.kind === kind);
  if (status) rows = rows.filter((row) => row.status === status);
  const pageSize = Math.min(50, Math.max(1, query?.pageSize ?? 20));
  const page = Math.max(1, query?.page ?? 1);
  return { learners: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize };
}

function summaries(identity: { learnerId?: string; driverId?: string; linkedDriverId?: string | null; historicalLearnerId?: string | null }) {
  const snapshot = getAcademyRepository().read();
  return snapshot.enrolments
    .filter(
      (item) =>
        (identity.learnerId && item.learnerId === identity.learnerId) ||
        (identity.driverId && item.driverId === identity.driverId) ||
        (identity.linkedDriverId && item.driverId === identity.linkedDriverId) ||
        (identity.historicalLearnerId && item.learnerId === identity.historicalLearnerId)
    )
    .map((enrolment) => {
      const course = snapshot.courses.find((item) => item.id === enrolment.courseId);
      const version = snapshot.versions.find((item) => item.id === enrolment.courseVersionId);
      return {
        id: enrolment.id,
        courseId: enrolment.courseId,
        courseTitle: version?.title ?? course?.title ?? "Course",
        courseVersionId: enrolment.courseVersionId,
        versionNumber: version?.versionNumber ?? 1,
        cycleNumber: enrolment.cycleNumber ?? 1,
        status: enrolment.status,
        completedAt: enrolment.completedAt ?? null,
        progressPercent: enrolmentProgress(snapshot, enrolment.id, enrolment.courseVersionId).percent,
        firstLessonId:
          snapshot.lessons
            .filter((lesson) => lesson.courseVersionId === enrolment.courseVersionId)
            .sort((a, b) => a.sortOrder - b.sortOrder)[0]?.id ?? null,
      };
    });
}

export function getLearnerDetail(identityId: string): LearnerDetailView {
  const { snapshot, learners, drivers } = learnersOf();
  const learner = learners.find((item) => item.id === identityId);
  if (learner) {
    return {
      id: learner.id,
      kind: "learner",
      displayName: learner.displayName,
      status: learner.status,
      linkedDriverId: learner.linkedDriverId,
      linkedDriverName: drivers.find((item) => item.id === learner.linkedDriverId)?.displayName ?? null,
      historicalLearnerId: learner.id,
      enrolments: summaries({ learnerId: learner.id, linkedDriverId: learner.linkedDriverId }),
    };
  }
  const driver = drivers.find((item) => item.id === identityId);
  if (!driver) throw new AcademyServiceError("Learner not found.", 404);
  const linked = learners.find((item) => item.linkedDriverId === driver.id);
  return {
    id: driver.id,
    kind: "driver",
    displayName: driver.displayName,
    status: "active",
    linkedDriverId: driver.id,
    linkedDriverName: driver.displayName,
    historicalLearnerId: linked?.id ?? null,
    enrolments: summaries({ driverId: driver.id, historicalLearnerId: linked?.id }),
  };
}

export function createExternalLearner(input: { displayName?: unknown; status?: unknown }, actor: string) {
  const repo = getAcademyRepository();
  const snapshot = repo.read();
  const displayName = typeof input.displayName === "string" ? input.displayName.trim() : "";
  if (displayName.length < 2) {
    throw new AcademyServiceError("Learner name is required.", 400, [{ field: "displayName", message: "Enter a display name." }]);
  }
  const organizationId = snapshot.courses[0]?.organizationId ?? "local-dev-org";
  const learner: LearnerRecord = {
    id: createId("learner"),
    organizationId,
    displayName,
    status: input.status === "invited" || input.status === "withdrawn" ? input.status : "active",
    linkedDriverId: null,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  snapshot.learners = [...(snapshot.learners ?? []), learner];
  snapshot.audit.unshift({
    id: createId("audit"),
    actor,
    action: "learner.create",
    objectType: "learner",
    objectId: learner.id,
    metadata: {},
    createdAt: nowIso(),
  });
  repo.write(snapshot);
  return getLearnerDetail(learner.id);
}

export function updateExternalLearner(
  learnerId: string,
  input: { displayName?: unknown; status?: unknown },
  actor: string
) {
  const repo = getAcademyRepository();
  const snapshot = repo.read();
  const learner = (snapshot.learners ?? []).find((item) => item.id === learnerId);
  if (!learner) throw new AcademyServiceError("Learner not found.", 404);
  if (typeof input.displayName === "string" && input.displayName.trim().length >= 2) {
    learner.displayName = input.displayName.trim();
  }
  if (input.status === "invited" || input.status === "active" || input.status === "withdrawn") {
    learner.status = input.status;
  }
  learner.updatedAt = nowIso();
  snapshot.audit.unshift({
    id: createId("audit"),
    actor,
    action: "learner.update",
    objectType: "learner",
    objectId: learner.id,
    metadata: {},
    createdAt: nowIso(),
  });
  repo.write(snapshot);
  return getLearnerDetail(learnerId);
}

export function convertLearnerToDriver(learnerId: string, driverId: unknown, actor: string) {
  if (typeof driverId !== "string" || !driverId) {
    throw new AcademyServiceError("Conversion requires an existing driver identity.", 400);
  }
  const repo = getAcademyRepository();
  const snapshot = repo.read();
  const learner = (snapshot.learners ?? []).find((item) => item.id === learnerId);
  if (!learner) throw new AcademyServiceError("Learner not found.", 404);
  if (!(snapshot.drivers ?? []).some((item) => item.id === driverId)) {
    throw new AcademyServiceError("Driver not found.", 404);
  }
  if (learner.linkedDriverId && learner.linkedDriverId !== driverId) {
    throw new AcademyServiceError("Academy learner is already linked to a different driver.", 409);
  }
  if ((snapshot.learners ?? []).some((item) => item.linkedDriverId === driverId && item.id !== learnerId)) {
    throw new AcademyServiceError("That driver is already linked to another learner.", 409);
  }
  learner.linkedDriverId = driverId;
  learner.updatedAt = nowIso();
  snapshot.audit.unshift({
    id: createId("audit"),
    actor,
    action: "learner.linked_to_driver",
    objectType: "learner",
    objectId: learner.id,
    metadata: { driverId },
    createdAt: nowIso(),
  });
  repo.write(snapshot);
  return getLearnerDetail(learnerId);
}

export function enrolIdentity(
  input: { courseId?: unknown; driverId?: unknown; learnerId?: unknown },
  actor: string
) {
  const repo = getAcademyRepository();
  const snapshot = repo.read();
  const courseId = typeof input.courseId === "string" ? input.courseId : "";
  const driverId = typeof input.driverId === "string" ? input.driverId : null;
  const learnerId = typeof input.learnerId === "string" ? input.learnerId : null;
  if ((driverId && learnerId) || (!driverId && !learnerId)) {
    throw new AcademyServiceError("Enrolment must use either a driver or a learner identity.", 400);
  }
  const course = snapshot.courses.find((item) => item.id === courseId);
  if (!course) throw new AcademyServiceError("Course not found.", 404);
  if (!course.currentPublishedVersionId) {
    throw new AcademyServiceError("Enrolment requires a published course version.", 409);
  }
  if (learnerId) {
    const learner = (snapshot.learners ?? []).find((item) => item.id === learnerId);
    if (!learner) throw new AcademyServiceError("Learner not found.", 404);
    if (learner.linkedDriverId) {
      throw new AcademyServiceError("A converted learner must enrol through the linked driver.", 409);
    }
  }
  if (driverId && !(snapshot.drivers ?? []).some((item) => item.id === driverId)) {
    throw new AcademyServiceError("Driver not found.", 404);
  }
  const open = snapshot.enrolments.find(
    (item) =>
      item.courseId === courseId &&
      (item.status === "invited" || item.status === "active") &&
      ((driverId && item.driverId === driverId) || (learnerId && item.learnerId === learnerId))
  );
  if (open) throw new AcademyServiceError("An open enrolment already exists for this course.", 409);
  const enrolment: EnrolmentRecord = {
    id: createId("enrolment"),
    organizationId: course.organizationId,
    courseId: course.id,
    courseVersionId: course.currentPublishedVersionId,
    learnerKey: driverId ?? learnerId ?? "",
    driverId,
    learnerId,
    cycleNumber: 1,
    status: "active",
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  snapshot.enrolments.push(enrolment);
  snapshot.audit.unshift({
    id: createId("audit"),
    actor,
    action: "enrolment.create",
    objectType: "enrolment",
    objectId: enrolment.id,
    metadata: {},
    createdAt: nowIso(),
  });
  repo.write(snapshot);
  return enrolment;
}

export function startRecertification(
  input: { courseId?: unknown; driverId?: unknown; learnerId?: unknown },
  actor: string
) {
  const repo = getAcademyRepository();
  const snapshot = repo.read();
  const courseId = typeof input.courseId === "string" ? input.courseId : "";
  const driverId = typeof input.driverId === "string" ? input.driverId : null;
  const learnerId = typeof input.learnerId === "string" ? input.learnerId : null;
  const course = snapshot.courses.find((item) => item.id === courseId);
  if (!course?.currentPublishedVersionId) {
    throw new AcademyServiceError("Recertification requires a published course version.", 409);
  }
  const linkedLearner = driverId
    ? (snapshot.learners ?? []).find((item) => item.linkedDriverId === driverId)
    : undefined;
  const previous = snapshot.enrolments
    .filter(
      (item) =>
        item.courseId === courseId &&
        ((driverId && item.driverId === driverId) ||
          (learnerId && item.learnerId === learnerId) ||
          (linkedLearner != null && item.learnerId === linkedLearner.id))
    )
    .sort((a, b) => (b.cycleNumber ?? 1) - (a.cycleNumber ?? 1))[0];
  if (!previous) throw new AcademyServiceError("Recertification requires a previous enrolment.", 409);
  if (previous.status === "invited" || previous.status === "active") {
    throw new AcademyServiceError("Finish or close the current enrolment before recertification.", 409);
  }
  const enrolment: EnrolmentRecord = {
    id: createId("enrolment"),
    organizationId: course.organizationId,
    courseId: course.id,
    courseVersionId: course.currentPublishedVersionId,
    learnerKey: driverId ?? learnerId ?? "",
    driverId,
    learnerId,
    cycleNumber: (previous.cycleNumber ?? 1) + 1,
    status: "active",
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  snapshot.enrolments.push(enrolment);
  snapshot.audit.unshift({
    id: createId("audit"),
    actor,
    action: "enrolment.recertify",
    objectType: "enrolment",
    objectId: enrolment.id,
    metadata: { previousEnrolmentId: previous.id },
    createdAt: nowIso(),
  });
  repo.write(snapshot);
  return enrolment;
}
