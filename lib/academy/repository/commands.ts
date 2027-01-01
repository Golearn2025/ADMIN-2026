import type {
  AcademyStoreSnapshot,
  CourseRecord,
  CourseVersionRecord,
  EnrolmentRecord,
  LearnerRecord,
  LessonProgressRecord,
  LessonRecord,
  MediaReference,
  ModuleRecord,
} from "../domain";

export type AcademyCommandContext = {
  organizationId: string;
  actorUserId: string | null;
};

export type AcademyAuditWrite = {
  action: string;
  objectType: string;
  objectId: string;
  metadata?: Record<string, string | number | boolean | null>;
};

export interface AcademyCommandRepository {
  readSnapshot(ctx: AcademyCommandContext): Promise<AcademyStoreSnapshot>;
  persistCatalog(ctx: AcademyCommandContext, before: AcademyStoreSnapshot, after: AcademyStoreSnapshot): Promise<void>;
  insertLearner(ctx: AcademyCommandContext, learner: LearnerRecord, audit: AcademyAuditWrite): Promise<void>;
  updateLearner(
    ctx: AcademyCommandContext,
    learnerId: string,
    patch: { displayName?: string; status?: LearnerRecord["status"] },
    audit: AcademyAuditWrite
  ): Promise<void>;
  linkLearnerToDriver(ctx: AcademyCommandContext, learnerId: string, driverId: string): Promise<void>;
  insertEnrolment(ctx: AcademyCommandContext, enrolment: EnrolmentRecord, audit: AcademyAuditWrite): Promise<void>;
  updateEnrolmentStatus(
    ctx: AcademyCommandContext,
    enrolmentId: string,
    status: EnrolmentRecord["status"],
    completedAt: string | null,
    audit: AcademyAuditWrite
  ): Promise<void>;
  upsertLessonProgress(
    ctx: AcademyCommandContext,
    progress: LessonProgressRecord,
    courseVersionId: string,
    audit: AcademyAuditWrite
  ): Promise<void>;
  withTransaction<T>(fn: (repo: AcademyCommandRepository) => Promise<T>): Promise<T>;
}

export type CatalogPersistPayload = {
  media: MediaReference[];
  courses: CourseRecord[];
  versions: CourseVersionRecord[];
  modules: ModuleRecord[];
  lessons: LessonRecord[];
};
