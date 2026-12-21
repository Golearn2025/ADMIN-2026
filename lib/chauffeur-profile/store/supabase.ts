import { createAdminClient } from "@/lib/supabase/admin";
import type { SupabaseClient } from "@supabase/supabase-js";
import { normaliseEmail } from "../email";
import type {
  AdminNote,
  AdminProfileDetail,
  AdminProfileSummary,
  CycleRecord,
  DraftRecord,
  DriverRecord,
  ProfileRecord,
  QuestionnaireStatus,
  SessionRecord,
  SubmissionRecord,
} from "../types";
import { buildAdminIntelligenceFields } from "../scoring/admin-fields";
import { buildIntelligenceSnapshot } from "../scoring/snapshot";
import { SCORE_VERSION_CODE, SCORE_WEIGHTS } from "../scoring/v1";
import type { AuditEntry, ProfileStore } from "./types";

function requireClient(): SupabaseClient {
  const client = createAdminClient();
  if (!client) throw new Error("Supabase service role is not configured");
  return client;
}

function mapDriver(row: {
  id: string;
  organization_id: string;
  email: string | null;
  status: string;
  deleted_at: string | null;
  first_name?: string | null;
  last_name?: string | null;
}): DriverRecord {
  return {
    id: row.id,
    organizationId: row.organization_id,
    email: row.email,
    status: row.status,
    deletedAt: row.deleted_at,
    firstName: row.first_name ?? null,
    lastName: row.last_name ?? null,
  };
}

function isMissingRelation(error: { message?: string; code?: string } | null): boolean {
  const message = error?.message ?? "";
  return (
    error?.code === "42P01" ||
    error?.code === "PGRST205" ||
    message.includes("does not exist") ||
    message.includes("schema cache")
  );
}

export function createSupabaseStore(client = requireClient()): ProfileStore {
  return {
    async schemaReady() {
      const { error } = await client.from("chauffeur_profiles").select("id").limit(1);
      if (!error) return true;
      if (isMissingRelation(error)) return false;
      throw error;
    },
    dataMode() {
      return "supabase";
    },
    async findDriversByEmail(email: string) {
      const normalised = normaliseEmail(email);
      const { data, error } = await client
        .from("drivers")
        .select("id, organization_id, email, status, deleted_at, first_name, last_name")
        .is("deleted_at", null)
        .ilike("email", normalised);
      if (error) throw error;
      return (data ?? [])
        .map(mapDriver)
        .filter((driver) => normaliseEmail(driver.email) === normalised);
    },
    async getDriverById(driverId: string) {
      const { data, error } = await client
        .from("drivers")
        .select("id, organization_id, email, status, deleted_at, first_name, last_name")
        .eq("id", driverId)
        .maybeSingle();
      if (error) throw error;
      return data ? mapDriver(data) : null;
    },
    async getProfileByDriverId(driverId: string) {
      const { data, error } = await client
        .from("chauffeur_profiles")
        .select("id, driver_id, organization_id, current_cycle_id, current_status")
        .eq("driver_id", driverId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        id: data.id,
        driverId: data.driver_id,
        organizationId: data.organization_id,
        currentCycleId: data.current_cycle_id,
        currentStatus: data.current_status as QuestionnaireStatus,
      };
    },
    async ensureProfileAndOpenCycle(driver: DriverRecord) {
      let profile = await this.getProfileByDriverId(driver.id);
      if (!profile) {
        const { data, error } = await client
          .from("chauffeur_profiles")
          .insert({
            driver_id: driver.id,
            organization_id: driver.organizationId,
            current_status: "NOT_STARTED",
          })
          .select("id, driver_id, organization_id, current_cycle_id, current_status")
          .single();
        if (error) throw error;
        profile = {
          id: data.id,
          driverId: data.driver_id,
          organizationId: data.organization_id,
          currentCycleId: data.current_cycle_id,
          currentStatus: data.current_status as QuestionnaireStatus,
        };
      }

      if (profile.currentCycleId) {
        const cycle = await this.getCycle(profile.currentCycleId);
        if (cycle) return { profile, cycle };
      }

      const { data: version, error: versionError } = await client
        .from("chauffeur_questionnaire_versions")
        .select("id")
        .eq("is_active", true)
        .order("published_at", { ascending: false })
        .limit(1)
        .single();
      if (versionError) throw versionError;

      const { data: cycleRow, error: cycleError } = await client
        .from("chauffeur_submission_cycles")
        .insert({
          profile_id: profile.id,
          driver_id: driver.id,
          cycle_number: 1,
          questionnaire_version_id: version.id,
          status: "NOT_STARTED",
        })
        .select("id, profile_id, driver_id, cycle_number, questionnaire_version_id, status, submitted_at, locked_at")
        .single();
      if (cycleError) throw cycleError;

      const { error: profileError } = await client
        .from("chauffeur_profiles")
        .update({ current_cycle_id: cycleRow.id, updated_at: new Date().toISOString() })
        .eq("id", profile.id);
      if (profileError) throw profileError;

      return {
        profile: { ...profile, currentCycleId: cycleRow.id },
        cycle: {
          id: cycleRow.id,
          profileId: cycleRow.profile_id,
          driverId: cycleRow.driver_id,
          cycleNumber: cycleRow.cycle_number,
          versionId: cycleRow.questionnaire_version_id,
          status: cycleRow.status as QuestionnaireStatus,
          submittedAt: cycleRow.submitted_at,
          lockedAt: cycleRow.locked_at,
        },
      };
    },
    async getCycle(cycleId: string) {
      const { data, error } = await client
        .from("chauffeur_submission_cycles")
        .select("id, profile_id, driver_id, cycle_number, questionnaire_version_id, status, submitted_at, locked_at")
        .eq("id", cycleId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        id: data.id,
        profileId: data.profile_id,
        driverId: data.driver_id,
        cycleNumber: data.cycle_number,
        versionId: data.questionnaire_version_id,
        status: data.status as QuestionnaireStatus,
        submittedAt: data.submitted_at,
        lockedAt: data.locked_at,
      } satisfies CycleRecord;
    },
    async createSession(input) {
      const { data, error } = await client
        .from("chauffeur_questionnaire_sessions")
        .insert({
          driver_id: input.driverId,
          cycle_id: input.cycleId,
          token_hash: input.tokenHash,
          expires_at: input.expiresAt,
          created_ip_hash: input.ipHash,
        })
        .select("id, driver_id, cycle_id, token_hash, expires_at, invalidated_at")
        .single();
      if (error) throw error;
      return {
        id: data.id,
        driverId: data.driver_id,
        cycleId: data.cycle_id,
        tokenHash: data.token_hash,
        expiresAt: data.expires_at,
        invalidatedAt: data.invalidated_at,
      };
    },
    async getSessionByHash(tokenHash: string) {
      const { data, error } = await client
        .from("chauffeur_questionnaire_sessions")
        .select("id, driver_id, cycle_id, token_hash, expires_at, invalidated_at")
        .eq("token_hash", tokenHash)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        id: data.id,
        driverId: data.driver_id,
        cycleId: data.cycle_id,
        tokenHash: data.token_hash,
        expiresAt: data.expires_at,
        invalidatedAt: data.invalidated_at,
      } satisfies SessionRecord;
    },
    async touchSession(sessionId: string) {
      await client
        .from("chauffeur_questionnaire_sessions")
        .update({ last_seen_at: new Date().toISOString() })
        .eq("id", sessionId);
    },
    async invalidateCycleSessions(cycleId: string) {
      await client
        .from("chauffeur_questionnaire_sessions")
        .update({ invalidated_at: new Date().toISOString() })
        .eq("cycle_id", cycleId)
        .is("invalidated_at", null);
    },
    async saveDraft(draft: DraftRecord) {
      const { error } = await client.from("chauffeur_questionnaire_drafts").upsert(
        {
          session_id: draft.sessionId,
          cycle_id: draft.cycleId,
          driver_id: draft.driverId,
          answers: draft.answers,
          completion_pct: draft.completionPct,
          updated_at: draft.updatedAt,
        },
        { onConflict: "session_id" }
      );
      if (error) throw error;

      await client
        .from("chauffeur_submission_cycles")
        .update({ status: "IN_PROGRESS", updated_at: new Date().toISOString() })
        .eq("id", draft.cycleId)
        .in("status", ["NOT_STARTED", "IN_PROGRESS", "REOPENED"]);

      await client
        .from("chauffeur_profiles")
        .update({
          current_status: "IN_PROGRESS",
          completion_pct: draft.completionPct,
          updated_at: new Date().toISOString(),
        })
        .eq("driver_id", draft.driverId);
    },
    async getLatestDraftByCycle(cycleId: string) {
      const { data, error } = await client
        .from("chauffeur_questionnaire_drafts")
        .select("session_id, cycle_id, driver_id, answers, completion_pct, updated_at")
        .eq("cycle_id", cycleId)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        sessionId: data.session_id,
        cycleId: data.cycle_id,
        driverId: data.driver_id,
        answers: (data.answers ?? {}) as Record<string, unknown>,
        completionPct: Number(data.completion_pct ?? 0),
        updatedAt: data.updated_at,
      };
    },
    async getDraftBySession(sessionId: string) {
      const { data, error } = await client
        .from("chauffeur_questionnaire_drafts")
        .select("session_id, cycle_id, driver_id, answers, completion_pct, updated_at")
        .eq("session_id", sessionId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        sessionId: data.session_id,
        cycleId: data.cycle_id,
        driverId: data.driver_id,
        answers: (data.answers ?? {}) as Record<string, unknown>,
        completionPct: Number(data.completion_pct ?? 0),
        updatedAt: data.updated_at,
      };
    },
    async submit(input) {
      const { data, error } = await client.rpc("chauffeur_submit_questionnaire", {
        p_token_hash: input.session.tokenHash,
        p_answers: input.answers,
        p_idempotency_key: input.idempotencyKey,
        p_completion_pct: input.completionPct,
      });
      if (error) {
        if (error.message.includes("already_submitted")) throw new Error("already_submitted");
        if (error.message.includes("invalid_session")) throw new Error("invalid_session");
        throw error;
      }
      const submissions = await this.listSubmissions(input.session.driverId);
      const created = submissions.find((row) => row.id === data);
      if (!created) throw new Error("submit_failed");
      try {
        await this.saveIntelligenceSnapshot({
          driverId: created.driverId,
          submissionId: created.id,
          answers: created.answers,
          completionPct: input.completionPct,
        });
      } catch {
        // Submission remains valid even if intelligence projection needs a later backfill.
      }
      return created;
    },
    async listSubmissions(driverId: string) {
      const { data, error } = await client
        .from("chauffeur_submissions")
        .select("id, cycle_id, profile_id, driver_id, answers, submitted_at, idempotency_key")
        .eq("driver_id", driverId)
        .order("submitted_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map(
        (row): SubmissionRecord => ({
          id: row.id,
          cycleId: row.cycle_id,
          profileId: row.profile_id,
          driverId: row.driver_id,
          answers: (row.answers ?? {}) as Record<string, unknown>,
          submittedAt: row.submitted_at,
          idempotencyKey: row.idempotency_key,
        })
      );
    },
    async reopen(input) {
      const { data, error } = await client.rpc("chauffeur_reopen_questionnaire", {
        p_driver_id: input.driverId,
        p_admin_user_id: input.adminUserId,
        p_reason: input.reason ?? null,
      });
      if (error) throw error;
      const cycle = await this.getCycle(data as string);
      if (!cycle) throw new Error("reopen_failed");
      return cycle;
    },
    async markReviewed(input) {
      const profile = await this.getProfileByDriverId(input.driverId);
      if (!profile?.currentCycleId) throw new Error("profile_not_found");
      const cycle = await this.getCycle(profile.currentCycleId);
      if (!cycle || (cycle.status !== "SUBMITTED" && cycle.status !== "REVIEWED")) {
        throw new Error("cycle_not_submitted");
      }

      const { error: cycleError } = await client
        .from("chauffeur_submission_cycles")
        .update({
          status: "REVIEWED",
          reviewed_at: new Date().toISOString(),
          reviewed_by: input.adminUserId,
          updated_at: new Date().toISOString(),
        })
        .eq("id", cycle.id);
      if (cycleError) throw cycleError;

      const { error: profileError } = await client
        .from("chauffeur_profiles")
        .update({
          current_status: "REVIEWED",
          last_reviewed_at: new Date().toISOString(),
          last_reviewed_by: input.adminUserId,
          updated_at: new Date().toISOString(),
        })
        .eq("id", profile.id);
      if (profileError) throw profileError;

      await this.audit({
        driverId: input.driverId,
        cycleId: cycle.id,
        actorType: "admin",
        actorId: input.adminUserId,
        action: "reviewed",
      });
    },
    async listAdminNotes(driverId: string) {
      const { data, error } = await client
        .from("chauffeur_admin_notes")
        .select("id, driver_id, cycle_id, note, created_by, created_at")
        .eq("driver_id", driverId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map(
        (row): AdminNote => ({
          id: row.id,
          driverId: row.driver_id,
          cycleId: row.cycle_id,
          note: row.note,
          createdBy: row.created_by,
          createdAt: row.created_at,
        })
      );
    },
    async addAdminNote(input) {
      const note = input.note.trim();
      if (!note) throw new Error("empty_note");
      const { data, error } = await client
        .from("chauffeur_admin_notes")
        .insert({
          driver_id: input.driverId,
          cycle_id: input.cycleId,
          note,
          created_by: input.adminUserId,
        })
        .select("id, driver_id, cycle_id, note, created_by, created_at")
        .single();
      if (error) throw error;
      return {
        id: data.id,
        driverId: data.driver_id,
        cycleId: data.cycle_id,
        note: data.note,
        createdBy: data.created_by,
        createdAt: data.created_at,
      } satisfies AdminNote;
    },
    async audit(entry: AuditEntry) {
      await client.from("chauffeur_profile_audit").insert({
        driver_id: entry.driverId,
        cycle_id: entry.cycleId,
        actor_type: entry.actorType,
        actor_id: entry.actorId,
        action: entry.action,
        metadata: entry.metadata ?? {},
      });
    },
    async listAdminProfiles() {
      if (!(await this.schemaReady())) return [];
      const { data: profiles, error } = await client
        .from("chauffeur_profiles")
        .select("driver_id, current_status, last_submitted_at, current_cycle_id, completion_pct");
      if (error) throw error;

      const rows = profiles ?? [];
      if (!rows.length) return [];

      const driverIds = rows.map((row) => row.driver_id);
      const cycleIds = rows
        .map((row) => row.current_cycle_id)
        .filter((id): id is string => typeof id === "string");

      const [{ data: drivers }, { data: cycles }, { data: submissions }] = await Promise.all([
        client
          .from("drivers")
          .select("id, email, status, first_name, last_name, deleted_at")
          .in("id", driverIds),
        cycleIds.length
          ? client
              .from("chauffeur_submission_cycles")
              .select("id, cycle_number, status, submitted_at")
              .in("id", cycleIds)
          : Promise.resolve({ data: [] as Array<{ id: string; cycle_number: number; status: string; submitted_at: string | null }> }),
        client
          .from("chauffeur_submissions")
          .select("id, driver_id, answers, submitted_at")
          .in("driver_id", driverIds)
          .order("submitted_at", { ascending: false }),
      ]);

      const driversById = new Map((drivers ?? []).map((row) => [row.id, row]));
      const cyclesById = new Map((cycles ?? []).map((row) => [row.id, row]));
      const latestByDriver = new Map<string, { answers: unknown; submittedAt: string; count: number }>();
      for (const submission of submissions ?? []) {
        const existing = latestByDriver.get(submission.driver_id);
        if (!existing) {
          latestByDriver.set(submission.driver_id, {
            answers: submission.answers,
            submittedAt: submission.submitted_at,
            count: 1,
          });
        } else {
          existing.count += 1;
        }
      }

      const summaries: AdminProfileSummary[] = [];
      for (const row of rows) {
        const driver = driversById.get(row.driver_id);
        if (!driver || driver.deleted_at) continue;
        const cycle = row.current_cycle_id ? cyclesById.get(row.current_cycle_id) : null;
        const latest = latestByDriver.get(row.driver_id);
        const completionPct = Number(row.completion_pct ?? (latest ? 100 : 0));
        const intelligence = buildAdminIntelligenceFields(latest?.answers ?? {}, completionPct);
        summaries.push({
          driverId: row.driver_id,
          email: driver.email,
          driverStatus: driver.status,
          firstName: driver.first_name ?? null,
          lastName: driver.last_name ?? null,
          questionnaireStatus: row.current_status as QuestionnaireStatus,
          cycleNumber: cycle?.cycle_number ?? null,
          lastSubmittedAt: row.last_submitted_at ?? cycle?.submitted_at ?? latest?.submittedAt ?? null,
          submissionCount: latest?.count ?? 0,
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
        });
      }

      return summaries.sort((a, b) => {
        const aTime = a.lastSubmittedAt ?? "";
        const bTime = b.lastSubmittedAt ?? "";
        return bTime.localeCompare(aTime);
      });
    },
    async getAdminProfile(driverId: string) {
      const driver = await this.getDriverById(driverId);
      if (!driver) return null;

      if (!(await this.schemaReady())) {
        return {
          driverId: driver.id,
          email: driver.email,
          driverStatus: driver.status,
          firstName: driver.firstName ?? null,
          lastName: driver.lastName ?? null,
          questionnaireStatus: "NOT_STARTED",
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
        } satisfies AdminProfileDetail;
      }

      const profile = await this.getProfileByDriverId(driverId);
      const cycle = profile?.currentCycleId ? await this.getCycle(profile.currentCycleId) : null;
      const submissions = profile ? await this.listSubmissions(driverId) : [];
      const latest = submissions[0];
      const completionPct = latest ? 100 : 0;
      const intelligence = buildAdminIntelligenceFields(latest?.answers ?? {}, completionPct);
      const { data: reopenRows } = await client
        .from("chauffeur_reopen_history")
        .select("previous_cycle_id, new_cycle_id, reopened_by, reason, created_at")
        .eq("driver_id", driverId)
        .order("created_at", { ascending: false });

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
        submissions: submissions.map((row) => ({
          id: row.id,
          submittedAt: row.submittedAt,
          cycleId: row.cycleId,
          answers: row.answers,
        })),
        reopenHistory: (reopenRows ?? []).map((row) => ({
          previousCycleId: row.previous_cycle_id,
          newCycleId: row.new_cycle_id,
          reopenedBy: row.reopened_by,
          reason: row.reason,
          createdAt: row.created_at,
        })),
        notes: await this.listAdminNotes(driverId),
        scoresReady: intelligence.scoresReady,
        scoreNotes: intelligence.scoreNotes,
        evidenceLevel: intelligence.evidenceLevel,
      };
    },
    async saveIntelligenceSnapshot(input) {
      const snapshot = buildIntelligenceSnapshot(input.answers, input.completionPct ?? 100);
      const versionId = await ensureScoreVersion(client);

      await client.from("chauffeur_profile_languages").delete().eq("submission_id", input.submissionId);
      await client.from("chauffeur_profile_location_scores").delete().eq("submission_id", input.submissionId);
      await client.from("chauffeur_commercial_rates").delete().eq("submission_id", input.submissionId);
      await client
        .from("chauffeur_internal_scores")
        .delete()
        .eq("submission_id", input.submissionId)
        .eq("score_version_id", versionId);

      if (snapshot.languages.length) {
        const { error } = await client.from("chauffeur_profile_languages").insert(
          snapshot.languages.map((row) => ({
            submission_id: input.submissionId,
            driver_id: input.driverId,
            language_code: row.languageCode,
            proficiency: row.proficiency,
          }))
        );
        if (error) throw error;
      }

      if (snapshot.locationScores.length) {
        const { error } = await client.from("chauffeur_profile_location_scores").insert(
          snapshot.locationScores.map((row) => ({
            submission_id: input.submissionId,
            driver_id: input.driverId,
            area_code: row.areaCode,
            score: row.score,
          }))
        );
        if (error) throw error;
      }

      if (snapshot.rates.length) {
        const { error } = await client.from("chauffeur_commercial_rates").insert(
          snapshot.rates.map((row) => ({
            submission_id: input.submissionId,
            driver_id: input.driverId,
            vehicle_category_id: row.vehicleCategoryId,
            rate_type: row.rateType,
            amount_gbp: row.amountGbp,
            vat_registered: row.vatRegistered,
          }))
        );
        if (error) throw error;
      }

      const { error: scoreError } = await client.from("chauffeur_internal_scores").insert(
        Object.entries(snapshot.scores.scores).map(([scoreCode, scoreValue]) => ({
          driver_id: input.driverId,
          submission_id: input.submissionId,
          score_version_id: versionId,
          score_code: scoreCode,
          score_value: scoreValue,
          evidence_level: "self_declared",
        }))
      );
      if (scoreError) throw scoreError;
    },
    async backfillIntelligence() {
      const latest = await this.listLatestSubmittedAnswers();
      let count = 0;
      for (const row of latest) {
        const { data } = await client
          .from("chauffeur_internal_scores")
          .select("id")
          .eq("submission_id", row.submissionId)
          .limit(1);
        if (data?.length) continue;
        await this.saveIntelligenceSnapshot(row);
        count += 1;
      }
      return count;
    },
    async listLatestSubmittedAnswers() {
      const { data, error } = await client
        .from("chauffeur_submissions")
        .select("id, driver_id, answers, submitted_at")
        .order("submitted_at", { ascending: false });
      if (error) throw error;
      const latest = new Map<string, { driverId: string; submissionId: string; answers: Record<string, unknown> }>();
      for (const row of data ?? []) {
        if (latest.has(row.driver_id)) continue;
        latest.set(row.driver_id, {
          driverId: row.driver_id,
          submissionId: row.id,
          answers: (row.answers ?? {}) as Record<string, unknown>,
        });
      }
      return [...latest.values()];
    },
  };
}

async function ensureScoreVersion(client: SupabaseClient): Promise<string> {
  const { data: existing } = await client
    .from("chauffeur_score_versions")
    .select("id")
    .eq("version_code", SCORE_VERSION_CODE)
    .maybeSingle();
  if (existing?.id) return existing.id;

  const { data, error } = await client
    .from("chauffeur_score_versions")
    .insert({
      version_code: SCORE_VERSION_CODE,
      weights: SCORE_WEIGHTS,
      is_active: true,
    })
    .select("id")
    .single();
  if (error) {
    const { data: raced } = await client
      .from("chauffeur_score_versions")
      .select("id")
      .eq("version_code", SCORE_VERSION_CODE)
      .maybeSingle();
    if (raced?.id) return raced.id;
    throw error;
  }
  return data.id;
}
