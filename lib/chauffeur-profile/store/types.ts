import type {
  AdminNote,
  AdminProfileDetail,
  AdminProfileSummary,
  CycleRecord,
  DraftRecord,
  DriverRecord,
  ProfileRecord,
  SessionRecord,
  SubmissionRecord,
} from "../types";

export type AuditEntry = {
  driverId: string | null;
  cycleId: string | null;
  actorType: "public_session" | "admin" | "system";
  actorId: string | null;
  action: string;
  metadata?: Record<string, unknown>;
};

export interface ProfileStore {
  schemaReady(): Promise<boolean>;
  dataMode(): "memory" | "supabase";
  findDriversByEmail(email: string): Promise<DriverRecord[]>;
  getDriverById(driverId: string): Promise<DriverRecord | null>;
  getProfileByDriverId(driverId: string): Promise<ProfileRecord | null>;
  ensureProfileAndOpenCycle(driver: DriverRecord): Promise<{
    profile: ProfileRecord;
    cycle: CycleRecord;
  }>;
  getCycle(cycleId: string): Promise<CycleRecord | null>;
  createSession(input: {
    driverId: string;
    cycleId: string;
    tokenHash: string;
    expiresAt: string;
    ipHash: string | null;
  }): Promise<SessionRecord>;
  getSessionByHash(tokenHash: string): Promise<SessionRecord | null>;
  touchSession(sessionId: string): Promise<void>;
  invalidateCycleSessions(cycleId: string): Promise<void>;
  saveDraft(draft: DraftRecord): Promise<void>;
  getDraftBySession(sessionId: string): Promise<DraftRecord | null>;
  getLatestDraftByCycle(cycleId: string): Promise<DraftRecord | null>;
  submit(input: {
    session: SessionRecord;
    answers: Record<string, unknown>;
    completionPct: number;
    idempotencyKey: string;
  }): Promise<SubmissionRecord>;
  listSubmissions(driverId: string): Promise<SubmissionRecord[]>;
  reopen(input: {
    driverId: string;
    adminUserId: string;
    reason?: string;
  }): Promise<CycleRecord>;
  markReviewed(input: {
    driverId: string;
    adminUserId: string;
  }): Promise<void>;
  listAdminNotes(driverId: string): Promise<AdminNote[]>;
  addAdminNote(input: {
    driverId: string;
    cycleId: string | null;
    note: string;
    adminUserId: string;
  }): Promise<AdminNote>;
  audit(entry: AuditEntry): Promise<void>;
  listAdminProfiles(): Promise<AdminProfileSummary[]>;
  getAdminProfile(driverId: string): Promise<AdminProfileDetail | null>;
  saveIntelligenceSnapshot(input: {
    driverId: string;
    submissionId: string;
    answers: Record<string, unknown>;
    completionPct?: number;
  }): Promise<void>;
  backfillIntelligence(): Promise<number>;
  listLatestSubmittedAnswers(): Promise<
    Array<{ driverId: string; submissionId: string; answers: Record<string, unknown> }>
  >;
}
