/**
 * Academy-only database contracts generated from the approved Phase 2A schema
 * plus the local stub identity tables. Shared Admin database.types.ts is not overwritten.
 */

export type AcademyMediaKind = "image" | "document" | "video";
export type AcademyCourseStatus = "draft" | "published" | "archived" | "superseded";
export type AcademyVersionStatus = "draft" | "published" | "archived" | "superseded";
export type AcademyAudience = "vl_chauffeur" | "partner_chauffeur" | "external_learner";
export type AcademyLearnerStatus = "invited" | "active" | "withdrawn";
export type AcademyEnrolmentStatus = "invited" | "active" | "completed" | "withdrawn" | "expired";
export type AcademyProgressStatus = "not_started" | "in_progress" | "completed";

export type AcademyMediaRow = {
  id: string;
  organization_id: string;
  storage_key: string;
  kind: AcademyMediaKind;
  alt: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type AcademyCourseRow = {
  id: string;
  organization_id: string;
  code: string;
  status: AcademyCourseStatus;
  current_draft_version_id: string | null;
  current_published_version_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type AcademyCourseVersionRow = {
  id: string;
  organization_id: string;
  course_id: string;
  version_number: number;
  status: AcademyVersionStatus;
  title: string;
  description: string;
  cover_media_id: string | null;
  category: string;
  audience: AcademyAudience;
  estimated_duration_minutes: number;
  required: boolean;
  language: string;
  content_hash: string | null;
  published_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type AcademyModuleRow = {
  id: string;
  organization_id: string;
  course_version_id: string;
  title: string;
  summary: string;
  sort_order: number;
};

export type AcademyLessonRow = {
  id: string;
  organization_id: string;
  module_id: string;
  course_version_id: string;
  title: string;
  template: string;
  minutes: number;
  icon: string;
  media_id: string | null;
  sort_order: number;
  content: unknown;
  created_at: string;
  updated_at: string;
};

export type AcademyLearnerRow = {
  id: string;
  organization_id: string;
  auth_user_id: string | null;
  linked_driver_id: string | null;
  display_name: string;
  status: AcademyLearnerStatus;
  created_at: string;
  updated_at: string;
};

export type AcademyEnrolmentRow = {
  id: string;
  organization_id: string;
  course_id: string;
  course_version_id: string;
  driver_id: string | null;
  learner_id: string | null;
  cycle_number: number;
  status: AcademyEnrolmentStatus;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type AcademyLessonProgressRow = {
  id: string;
  organization_id: string;
  enrolment_id: string;
  lesson_id: string;
  course_version_id: string;
  status: AcademyProgressStatus;
  selected_answer_id: string | null;
  last_result_correct: boolean | null;
  completed_at: string | null;
  updated_at: string;
};

export type AcademyAuditRow = {
  id: string;
  organization_id: string;
  actor_user_id: string | null;
  action: string;
  object_type: string;
  object_id: string;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type AcademyDriverRow = {
  id: string;
  organization_id: string;
  user_id: string | null;
  first_name: string | null;
  last_name: string | null;
  name: string | null;
};

export type AcademyDatabase = {
  academy_media: AcademyMediaRow;
  academy_courses: AcademyCourseRow;
  academy_course_versions: AcademyCourseVersionRow;
  academy_modules: AcademyModuleRow;
  academy_lessons: AcademyLessonRow;
  academy_learners: AcademyLearnerRow;
  academy_enrolments: AcademyEnrolmentRow;
  academy_lesson_progress: AcademyLessonProgressRow;
  academy_audit: AcademyAuditRow;
  drivers: AcademyDriverRow;
};
