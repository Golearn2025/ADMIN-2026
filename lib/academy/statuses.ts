export const COURSE_STATUSES = ["draft", "published", "archived", "superseded"] as const;
export type CourseStatus = (typeof COURSE_STATUSES)[number];

export const COURSE_VERSION_STATUSES = ["draft", "published", "archived", "superseded"] as const;
export type CourseVersionStatus = (typeof COURSE_VERSION_STATUSES)[number];

export const LESSON_PROGRESS_STATUSES = ["not_started", "in_progress", "completed"] as const;
export type LessonProgressStatus = (typeof LESSON_PROGRESS_STATUSES)[number];

export const ENROLMENT_STATUSES = ["invited", "active", "completed", "withdrawn", "expired"] as const;
export type EnrolmentStatus = (typeof ENROLMENT_STATUSES)[number];

export const ATTEMPT_STATUSES = ["started", "submitted", "scored", "expired", "void"] as const;
export type AttemptStatus = (typeof ATTEMPT_STATUSES)[number];

export const CERTIFICATE_STATUSES = ["issued", "revoked"] as const;
export type CertificateStatus = (typeof CERTIFICATE_STATUSES)[number];

export const MEDIA_KINDS = ["image", "document", "video"] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export const AUDIENCES = ["vl_chauffeur", "partner_chauffeur", "external_learner"] as const;
export type CourseAudience = (typeof AUDIENCES)[number];

export const COURSE_LANGUAGES = ["en-GB"] as const;
export type CourseLanguage = (typeof COURSE_LANGUAGES)[number];

export function isCourseStatus(value: unknown): value is CourseStatus {
  return typeof value === "string" && (COURSE_STATUSES as readonly string[]).includes(value);
}

export function isMutableVersionStatus(status: CourseVersionStatus): boolean {
  return status === "draft";
}
