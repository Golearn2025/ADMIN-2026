import { randomUUID } from "crypto";
import type {
  AdminNote,
  CycleRecord,
  DraftRecord,
  DriverRecord,
  ProfileRecord,
  SessionRecord,
  SubmissionRecord,
} from "../types";
import { normaliseEmail } from "../email";
import { completionPercent, validateDraft } from "../questionnaire/validation";
import { buildAdminIntelligenceFields } from "../scoring/admin-fields";
import { buildIntelligenceSnapshot } from "../scoring/snapshot";
import type { AuditEntry, ProfileStore } from "./types";

type MemoryState = {
  drivers: DriverRecord[];
  profiles: ProfileRecord[];
  cycles: CycleRecord[];
  sessions: SessionRecord[];
  drafts: DraftRecord[];
  submissions: SubmissionRecord[];
  reopenHistory: Array<{
    driverId: string;
    previousCycleId: string;
    newCycleId: string;
    reopenedBy: string;
    reason?: string;
    createdAt: string;
  }>;
  notes: AdminNote[];
  audit: AuditEntry[];
  versionId: string;
  intelligenceSubmissionIds: string[];
};

function nowIso() {
  return new Date().toISOString();
}

export function createMemoryStore(seed: DriverRecord[] = []): ProfileStore & {
  state: MemoryState;
  rememberDriver(driver: DriverRecord): void;
} {
  const state: MemoryState = {
    drivers: [...seed],
    profiles: [],
    cycles: [],
    sessions: [],
    drafts: [],
    submissions: [],
    reopenHistory: [],
    notes: [],
    audit: [],
    versionId: "version-v1",
    intelligenceSubmissionIds: [],
  };

  const locks = new Map<string, Promise<void>>();

  async function withLock<T>(key: string, fn: () => Promise<T> | T): Promise<T> {
    const previous = locks.get(key) ?? Promise.resolve();
    let release: () => void = () => undefined;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    locks.set(
      key,
      previous.then(() => current)
    );
    await previous;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  const store: ProfileStore & {
    state: MemoryState;
    rememberDriver(driver: DriverRecord): void;
  } = {
    state,
    rememberDriver(driver: DriverRecord) {
      const index = state.drivers.findIndex((row) => row.id === driver.id);
      if (index >= 0) state.drivers[index] = { ...state.drivers[index], ...driver };
      else state.drivers.push(driver);
    },
    async schemaReady() {
      return true;
    },
    dataMode() {
      return "memory";
    },
    async findDriversByEmail(email: string) {
      const normalised = normaliseEmail(email);
      return state.drivers.filter(
        (driver) =>
          !driver.deletedAt && normaliseEmail(driver.email) === normalised
      );
    },
    async getDriverById(driverId: string) {
      return state.drivers.find((driver) => driver.id === driverId) ?? null;
    },
    async getProfileByDriverId(driverId: string) {
      return state.profiles.find((profile) => profile.driverId === driverId) ?? null;
    },
    async ensureProfileAndOpenCycle(driver: DriverRecord) {
      return withLock(driver.id, async () => {
        store.rememberDriver(driver);
        let profile = state.profiles.find((row) => row.driverId === driver.id);
        if (!profile) {
          profile = {
            id: randomUUID(),
            driverId: driver.id,
            organizationId: driver.organizationId,
            currentCycleId: null,
            currentStatus: "NOT_STARTED",
          };
          state.profiles.push(profile);
        }

        let cycle = profile.currentCycleId
          ? state.cycles.find((row) => row.id === profile?.currentCycleId) ?? null
          : null;

        if (!cycle) {
          cycle = {
            id: randomUUID(),
            profileId: profile.id,
            driverId: driver.id,
            cycleNumber: 1,
            versionId: state.versionId,
            status: "NOT_STARTED",
            submittedAt: null,
            lockedAt: null,
          };
          state.cycles.push(cycle);
          profile.currentCycleId = cycle.id;
        }

        return { profile, cycle };
      });
    },
    async getCycle(cycleId: string) {
      return state.cycles.find((cycle) => cycle.id === cycleId) ?? null;
    },
    async createSession(input) {
      const session: SessionRecord = {
        id: randomUUID(),
        driverId: input.driverId,
        cycleId: input.cycleId,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
        invalidatedAt: null,
      };
      state.sessions.push(session);
      return session;
    },
    async getSessionByHash(tokenHash: string) {
      return state.sessions.find((session) => session.tokenHash === tokenHash) ?? null;
    },
    async touchSession() {
      return;
    },
    async invalidateCycleSessions(cycleId: string) {
      const stamp = nowIso();
      for (const session of state.sessions) {
        if (session.cycleId === cycleId && !session.invalidatedAt) {
          session.invalidatedAt = stamp;
        }
      }
    },
    async saveDraft(draft: DraftRecord) {
      const index = state.drafts.findIndex((row) => row.sessionId === draft.sessionId);
      if (index >= 0) state.drafts[index] = draft;
      else state.drafts.push(draft);

      const cycle = state.cycles.find((row) => row.id === draft.cycleId);
      if (cycle && (cycle.status === "NOT_STARTED" || cycle.status === "REOPENED")) {
        cycle.status = "IN_PROGRESS";
      }
      const profile = state.profiles.find((row) => row.driverId === draft.driverId);
      if (profile && (profile.currentStatus === "NOT_STARTED" || profile.currentStatus === "REOPENED")) {
        profile.currentStatus = "IN_PROGRESS";
      }
    },
    async getDraftBySession(sessionId: string) {
      return state.drafts.find((draft) => draft.sessionId === sessionId) ?? null;
    },
    async getLatestDraftByCycle(cycleId: string) {
      return (
        state.drafts
          .filter((draft) => draft.cycleId === cycleId)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null
      );
    },
    async submit(input) {
      return withLock(input.session.driverId, async () => {
        const existing = state.submissions.find(
          (row) =>
            row.driverId === input.session.driverId &&
            row.idempotencyKey === input.idempotencyKey
        );
        if (existing) return existing;

        const cycle = state.cycles.find((row) => row.id === input.session.cycleId);
        if (!cycle) throw new Error("invalid_session");
        if (cycle.status === "SUBMITTED" || cycle.status === "REVIEWED" || cycle.lockedAt) {
          throw new Error("already_submitted");
        }

        const submission: SubmissionRecord = {
          id: randomUUID(),
          cycleId: cycle.id,
          profileId: cycle.profileId,
          driverId: cycle.driverId,
          answers: input.answers,
          submittedAt: nowIso(),
          idempotencyKey: input.idempotencyKey,
        };
        state.submissions.push(submission);
        cycle.status = "SUBMITTED";
        cycle.submittedAt = submission.submittedAt;
        cycle.lockedAt = submission.submittedAt;

        const profile = state.profiles.find((row) => row.id === cycle.profileId);
        if (profile) profile.currentStatus = "SUBMITTED";

        await store.invalidateCycleSessions(cycle.id);
        await store.saveIntelligenceSnapshot({
          driverId: submission.driverId,
          submissionId: submission.id,
          answers: submission.answers,
          completionPct: input.completionPct,
        });
        return submission;
      });
    },
    async listSubmissions(driverId: string) {
      return state.submissions.filter((row) => row.driverId === driverId);
    },
    async reopen(input) {
      return withLock(input.driverId, async () => {
        const profile = state.profiles.find((row) => row.driverId === input.driverId);
        if (!profile?.currentCycleId) throw new Error("profile_not_found");
        const current = state.cycles.find((row) => row.id === profile.currentCycleId);
        if (!current || (current.status !== "SUBMITTED" && current.status !== "REVIEWED")) {
          throw new Error("cycle_not_locked");
        }

        const next: CycleRecord = {
          id: randomUUID(),
          profileId: profile.id,
          driverId: input.driverId,
          cycleNumber: current.cycleNumber + 1,
          versionId: state.versionId,
          status: "REOPENED",
          submittedAt: null,
          lockedAt: null,
        };
        state.cycles.push(next);
        profile.currentCycleId = next.id;
        profile.currentStatus = "REOPENED";
        state.reopenHistory.push({
          driverId: input.driverId,
          previousCycleId: current.id,
          newCycleId: next.id,
          reopenedBy: input.adminUserId,
          reason: input.reason,
          createdAt: nowIso(),
        });
        return next;
      });
    },
    async markReviewed(input) {
      return withLock(input.driverId, async () => {
        const profile = state.profiles.find((row) => row.driverId === input.driverId);
        if (!profile?.currentCycleId) throw new Error("profile_not_found");
        const cycle = state.cycles.find((row) => row.id === profile.currentCycleId);
        if (!cycle || (cycle.status !== "SUBMITTED" && cycle.status !== "REVIEWED")) {
          throw new Error("cycle_not_submitted");
        }
        cycle.status = "REVIEWED";
        profile.currentStatus = "REVIEWED";
        await store.audit({
          driverId: input.driverId,
          cycleId: cycle.id,
          actorType: "admin",
          actorId: input.adminUserId,
          action: "reviewed",
        });
      });
    },
    async listAdminNotes(driverId: string) {
      return state.notes
        .filter((note) => note.driverId === driverId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async addAdminNote(input) {
      const note: AdminNote = {
        id: randomUUID(),
        driverId: input.driverId,
        cycleId: input.cycleId,
        note: input.note.trim(),
        createdBy: input.adminUserId,
        createdAt: nowIso(),
      };
      if (!note.note) throw new Error("empty_note");
      state.notes.push(note);
      return note;
    },
    async audit(entry: AuditEntry) {
      state.audit.push(entry);
    },
    async listAdminProfiles() {
      return state.drivers
        .filter((driver) => state.profiles.some((profile) => profile.driverId === driver.id))
        .map((driver) => {
          const profile = state.profiles.find((row) => row.driverId === driver.id);
          const cycle = profile?.currentCycleId
            ? state.cycles.find((row) => row.id === profile.currentCycleId)
            : undefined;
          const submissions = state.submissions.filter((row) => row.driverId === driver.id);
          const latest = [...submissions].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0];
          const completionPct = latest
            ? 100
            : completionPercent(validateDraft({}).answers);
          const intelligence = buildAdminIntelligenceFields(latest?.answers ?? {}, completionPct);
          return {
            driverId: driver.id,
            email: driver.email,
            driverStatus: driver.status,
            firstName: driver.firstName ?? null,
            lastName: driver.lastName ?? null,
            questionnaireStatus: profile?.currentStatus ?? "NOT_STARTED",
            cycleNumber: cycle?.cycleNumber ?? null,
            lastSubmittedAt: cycle?.submittedAt ?? latest?.submittedAt ?? null,
            submissionCount: submissions.length,
            completionPct,
            experienceLabel: intelligence.experienceLabel,
            languagesLabel: intelligence.languagesLabel,
            locationLabel: intelligence.locationLabel,
            vehicleCategoriesLabel: intelligence.vehicleCategoriesLabel,
            weeklyVolumeLabel: intelligence.weeklyVolumeLabel,
            heathrowLuxuryLabel: intelligence.heathrowLuxuryLabel,
            overallScore: intelligence.overallScore,
            experienceScore: intelligence.experienceScore,
            commercialScore: intelligence.commercialScore,
            languageCodes: intelligence.languageCodes,
            locationDistrict: intelligence.locationDistrict,
            vehicleCategoryIds: intelligence.vehicleCategoryIds,
            scores: intelligence.scores,
          };
        });
    },
    async getAdminProfile(driverId: string) {
      const driver = state.drivers.find((row) => row.id === driverId);
      if (!driver) {
        return {
          driverId,
          email: null,
          driverStatus: "unknown",
          firstName: null,
          lastName: null,
          questionnaireStatus: "NOT_STARTED" as const,
          cycleNumber: null,
          lastSubmittedAt: null,
          submissionCount: 0,
          completionPct: 0,
          experienceLabel: null,
          languagesLabel: null,
          locationLabel: null,
          vehicleCategoriesLabel: null,
          weeklyVolumeLabel: null,
          heathrowLuxuryLabel: null,
          overallScore: null,
          experienceScore: null,
          commercialScore: null,
          languageCodes: [],
          locationDistrict: null,
          vehicleCategoryIds: [],
          scores: null,
          submissions: [],
          reopenHistory: [],
          notes: [],
          scoresReady: false,
          scoreNotes: [],
          evidenceLevel: null,
        };
      }
      const summaries = await store.listAdminProfiles();
      const summary = summaries.find((row) => row.driverId === driverId);
      if (!summary) return null;
      return {
        ...summary,
        submissions: state.submissions
          .filter((row) => row.driverId === driverId)
          .map((row) => ({
            id: row.id,
            submittedAt: row.submittedAt,
            cycleId: row.cycleId,
            answers: row.answers,
          })),
        reopenHistory: state.reopenHistory
          .filter((row) => row.driverId === driverId)
          .map((row) => ({
            previousCycleId: row.previousCycleId,
            newCycleId: row.newCycleId,
            reopenedBy: row.reopenedBy,
            reason: row.reason ?? null,
            createdAt: row.createdAt,
          })),
        notes: await store.listAdminNotes(driverId),
        scoresReady: Boolean(summary.overallScore != null),
        scoreNotes: summary.scores
          ? [
              "Scores are based on self-declared questionnaire answers.",
              "They are not verified operational performance.",
              "Higher requested rates do not reduce any score.",
              "Scores must not be used for automatic exclusion or booking allocation.",
            ]
          : [],
        evidenceLevel: summary.overallScore != null ? "self_declared" : null,
      };
    },
    async saveIntelligenceSnapshot(input) {
      buildIntelligenceSnapshot(input.answers, input.completionPct ?? 100);
      if (!state.intelligenceSubmissionIds.includes(input.submissionId)) {
        state.intelligenceSubmissionIds.push(input.submissionId);
      }
    },
    async backfillIntelligence() {
      let count = 0;
      for (const submission of state.submissions) {
        if (state.intelligenceSubmissionIds.includes(submission.id)) continue;
        await store.saveIntelligenceSnapshot({
          driverId: submission.driverId,
          submissionId: submission.id,
          answers: submission.answers,
        });
        count += 1;
      }
      return count;
    },
    async listLatestSubmittedAnswers() {
      const latest = new Map<string, { driverId: string; submissionId: string; answers: Record<string, unknown>; submittedAt: string }>();
      for (const submission of state.submissions) {
        const current = latest.get(submission.driverId);
        if (!current || submission.submittedAt > current.submittedAt) {
          latest.set(submission.driverId, {
            driverId: submission.driverId,
            submissionId: submission.id,
            answers: submission.answers,
            submittedAt: submission.submittedAt,
          });
        }
      }
      return [...latest.values()].map(({ driverId, submissionId, answers }) => ({
        driverId,
        submissionId,
        answers,
      }));
    },
  };

  return store;
}

export const SYNTHETIC_DRIVERS: DriverRecord[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    organizationId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    email: "eligible.draft@example.test",
    status: "draft",
    deletedAt: null,
    firstName: "Elena",
    lastName: "Draft",
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    organizationId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    email: "eligible.pending@example.test",
    status: "pending_approval",
    deletedAt: null,
    firstName: "Pavel",
    lastName: "Pending",
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    organizationId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    email: "eligible.approved@example.test",
    status: "approved",
    deletedAt: null,
    firstName: "Adrian",
    lastName: "Approved",
  },
  {
    id: "44444444-4444-4444-8444-444444444444",
    organizationId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    email: "suspended.driver@example.test",
    status: "suspended",
    deletedAt: null,
    firstName: "Sara",
    lastName: "Suspended",
  },
  {
    id: "55555555-5555-4555-8555-555555555555",
    organizationId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    email: "inactive.driver@example.test",
    status: "inactive",
    deletedAt: null,
    firstName: "Ian",
    lastName: "Inactive",
  },
];
