export const QUESTIONNAIRE_STATUSES = [
  "NOT_STARTED",
  "IN_PROGRESS",
  "SUBMITTED",
  "REVIEWED",
  "REOPENED",
] as const;

export type QuestionnaireStatus = (typeof QUESTIONNAIRE_STATUSES)[number];

export type DriverRecord = {
  id: string;
  organizationId: string;
  email: string | null;
  status: string;
  deletedAt: string | null;
  firstName?: string | null;
  lastName?: string | null;
};

export type CycleRecord = {
  id: string;
  profileId: string;
  driverId: string;
  cycleNumber: number;
  versionId: string;
  status: QuestionnaireStatus;
  submittedAt: string | null;
  lockedAt: string | null;
};

export type ProfileRecord = {
  id: string;
  driverId: string;
  organizationId: string;
  currentCycleId: string | null;
  currentStatus: QuestionnaireStatus;
};

export type SessionRecord = {
  id: string;
  driverId: string;
  cycleId: string;
  tokenHash: string;
  expiresAt: string;
  invalidatedAt: string | null;
};

export type DraftRecord = {
  sessionId: string;
  cycleId: string;
  driverId: string;
  answers: Record<string, unknown>;
  completionPct: number;
  updatedAt: string;
};

export type SubmissionRecord = {
  id: string;
  cycleId: string;
  profileId: string;
  driverId: string;
  answers: Record<string, unknown>;
  submittedAt: string;
  idempotencyKey: string;
};

export type AdminProfileSummary = {
  driverId: string;
  email: string | null;
  driverStatus: string;
  firstName: string | null;
  lastName: string | null;
  questionnaireStatus: QuestionnaireStatus | "NOT_STARTED";
  cycleNumber: number | null;
  lastSubmittedAt: string | null;
  submissionCount: number;
  completionPct: number;
  experienceLabel: string | null;
  languagesLabel: string | null;
  locationLabel: string | null;
  vehicleCategoriesLabel: string | null;
  weeklyVolumeLabel: string | null;
  heathrowLuxuryLabel: string | null;
  overallScore: number | null;
  experienceScore: number | null;
  commercialScore: number | null;
  languageCodes: string[];
  locationDistrict: string | null;
  vehicleCategoryIds: string[];
  scores: Record<string, number | null> | null;
};

export type AdminNote = {
  id: string;
  driverId: string;
  cycleId: string | null;
  note: string;
  createdBy: string;
  createdAt: string;
};

export type AdminProfileDetail = AdminProfileSummary & {
  submissions: Array<{
    id: string;
    submittedAt: string;
    cycleId: string;
    answers?: Record<string, unknown>;
  }>;
  reopenHistory: Array<{
    previousCycleId: string;
    newCycleId: string;
    reopenedBy: string;
    reason: string | null;
    createdAt: string;
  }>;
  notes: AdminNote[];
  scoresReady: boolean;
  scoreNotes: string[];
  evidenceLevel: "self_declared" | null;
};

export type PublicStartResult =
  | { available: true }
  | { available: false; message: string };

export const GENERIC_UNAVAILABLE =
  "This questionnaire is not available for the details provided.";

export const SESSION_TTL_MS = 2 * 60 * 60 * 1000;

export const PUBLIC_PROFILE_PATH = "/driver-profile";

export const PUBLIC_PROFILE_SHARE_URL = "https://profile.vantage-lane.com";

export const PUBLIC_PROFILE_ADMIN_FALLBACK_URL =
  "https://admin.vantage-lane.com/driver-profile";
