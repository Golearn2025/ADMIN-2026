import type {
  AttemptStatus,
  CertificateStatus,
  CourseAudience,
  CourseLanguage,
  CourseStatus,
  CourseVersionStatus,
  EnrolmentStatus,
  LessonProgressStatus,
  MediaKind,
} from "./statuses";
import type { LessonTemplateId } from "./templates";
import type { AssessmentProgramme, CertificateSettings, LessonMeta } from "./programme/types";

export type AcademyId = string;

export type MediaReference = {
  id: AcademyId;
  organizationId: AcademyId;
  key: string;
  kind: MediaKind;
  alt: string;
  localPublicPath: string | null;
  webpPublicPath: string | null;
  replaceable: true;
  objectPosition?: string;
  createdAt: string;
  updatedAt: string;
};

export type InstructionBlock = {
  id: AcademyId;
  tone: "positive" | "negative";
  title: string;
  body: string;
};

export type AnswerOptionDefinition = {
  id: AcademyId;
  label: string;
  /** Explanation shown when this incorrect answer is chosen. */
  feedback?: string;
};

export type PracticeDefinition = {
  id: AcademyId;
  label: string;
  heading: string;
  quote: string | null;
  prompt: string;
  answers: AnswerOptionDefinition[];
  correctAnswerId: AcademyId;
  feedbackCorrectTitle: string;
  feedbackCorrectBody: string;
  feedbackReviewTitle: string;
  feedbackReviewBody: string;
  approvedReply: string | null;
};

export type DoDontItem = {
  id: AcademyId;
  title: string;
  body: string;
};

export type ConversationTurn = {
  id: AcademyId;
  speaker: string;
  text: string;
};

export type ChecklistItem = {
  id: AcademyId;
  title: string;
  body: string;
  required: boolean;
};

export type TimelineStep = {
  id: AcademyId;
  title: string;
  body: string;
};

export type PolicyRule = {
  id: AcademyId;
  title: string;
  body: string;
};

export type LessonContent = {
  statement: string | null;
  body: string | null;
  instructions: InstructionBlock[];
  comparison: {
    doItems: DoDontItem[];
    dontItems: DoDontItem[];
  } | null;
  practice: PracticeDefinition | null;
  conversation: {
    setting: string;
    turns: ConversationTurn[];
  } | null;
  checklist: {
    items: ChecklistItem[];
  } | null;
  timeline: {
    steps: TimelineStep[];
  } | null;
  policy: {
    rules: PolicyRule[];
    closing: string | null;
  } | null;
  /** Further questions after `practice`, used by multi-question knowledge checks. */
  questions?: PracticeDefinition[];
  /** Stored form only: IDs of questions held in the question bank of the same course version. */
  questionRefs?: string[];
  objective?: string;
  meta?: LessonMeta;
  /** Question bank and exam rules. Stored on the final assessment lesson only. */
  assessment?: AssessmentProgramme;
  certificate?: CertificateSettings;
};

export type CourseRecord = {
  id: AcademyId;
  organizationId: AcademyId;
  code: string;
  title: string;
  description: string;
  coverMediaId: AcademyId | null;
  category: string;
  audience: CourseAudience;
  estimatedDurationMinutes: number;
  required: boolean;
  language: CourseLanguage;
  status: CourseStatus;
  currentDraftVersionId: AcademyId | null;
  currentPublishedVersionId: AcademyId | null;
  createdAt: string;
  updatedAt: string;
};

export type CourseVersionRecord = {
  id: AcademyId;
  courseId: AcademyId;
  versionNumber: number;
  status: CourseVersionStatus;
  title: string;
  description: string;
  coverMediaId: AcademyId | null;
  coverObjectPosition?: string | null;
  category: string;
  audience: CourseAudience;
  estimatedDurationMinutes: number;
  required: boolean;
  language: CourseLanguage;
  contentHash: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ModuleRecord = {
  id: AcademyId;
  courseVersionId: AcademyId;
  title: string;
  summary: string;
  sortOrder: number;
};

export type LessonRecord = {
  id: AcademyId;
  moduleId: AcademyId;
  courseVersionId: AcademyId;
  title: string;
  template: LessonTemplateId;
  minutes: number;
  icon: string;
  mediaId: AcademyId | null;
  mediaObjectPosition?: string | null;
  sortOrder: number;
  content: LessonContent;
  createdAt: string;
  updatedAt: string;
};

export type LearnerStatus = "invited" | "active" | "withdrawn";

export type LearnerRecord = {
  id: AcademyId;
  organizationId: AcademyId;
  displayName: string;
  status: LearnerStatus;
  linkedDriverId: AcademyId | null;
  hasLogin?: boolean;
  createdAt: string;
  updatedAt: string;
};

export type DriverIdentityRecord = {
  id: AcademyId;
  organizationId: AcademyId;
  displayName: string;
  status?: string;
  hasLogin?: boolean;
};

export type EnrolmentRecord = {
  id: AcademyId;
  organizationId: AcademyId;
  courseId: AcademyId;
  courseVersionId: AcademyId;
  learnerKey: string;
  driverId?: AcademyId | null;
  learnerId?: AcademyId | null;
  cycleNumber?: number;
  status: EnrolmentStatus;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type LessonProgressRecord = {
  id: AcademyId;
  enrolmentId: AcademyId;
  lessonId: AcademyId;
  status: LessonProgressStatus;
  selectedAnswerId: AcademyId | null;
  lastResultCorrect: boolean | null;
  /** Correct answers given so far, by question ID. */
  answers?: Record<string, string>;
  completedAt?: string | null;
  updatedAt: string;
};

export type AssessmentVersionRecord = {
  id: AcademyId;
  courseVersionId: AcademyId;
  title: string;
  passMarkPercent: number | null;
  maxAttempts: number | null;
  status: CourseVersionStatus;
};

export type CertificateRecord = {
  id: AcademyId;
  enrolmentId: AcademyId;
  courseVersionId: AcademyId;
  status: CertificateStatus;
  issuedAt: string;
};

export type AuditEventRecord = {
  id: AcademyId;
  actor: string;
  action: string;
  objectType: string;
  objectId: AcademyId;
  metadata: Record<string, string | number | boolean | null>;
  createdAt: string;
};

export type AcademyStoreSnapshot = {
  media: MediaReference[];
  courses: CourseRecord[];
  versions: CourseVersionRecord[];
  modules: ModuleRecord[];
  lessons: LessonRecord[];
  learners?: LearnerRecord[];
  drivers?: DriverIdentityRecord[];
  enrolments: EnrolmentRecord[];
  progress: LessonProgressRecord[];
  assessments: AssessmentVersionRecord[];
  certificates: CertificateRecord[];
  audit: AuditEventRecord[];
};
