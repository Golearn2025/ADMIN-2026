import { createOpaqueToken, getSessionSecret, hashIp, hashToken } from "./crypto";
import { isPlausibleEmail, normaliseEmail } from "./email";
import { isEligibleDriverStatus } from "./eligibility";
import { isPhase1Placeholder, validateDraft, validateSubmission } from "./questionnaire/validation";
import { getProfileStore } from "./store";
import {
  GENERIC_UNAVAILABLE,
  SESSION_TTL_MS,
  type PublicStartResult,
} from "./types";

function cycleIsOpen(status: string): boolean {
  return status === "NOT_STARTED" || status === "IN_PROGRESS" || status === "REOPENED";
}

export async function startQuestionnaire(input: {
  email: string;
  ip: string;
  honeypot?: string;
}): Promise<PublicStartResult & { token?: string }> {
  if (input.honeypot) {
    return { available: false, message: GENERIC_UNAVAILABLE };
  }

  const email = normaliseEmail(input.email);
  if (!isPlausibleEmail(email)) {
    return { available: false, message: GENERIC_UNAVAILABLE };
  }

  const store = getProfileStore();
  const matches = await store.findDriversByEmail(email);
  if (matches.length !== 1) {
    await store.audit({
      driverId: null,
      cycleId: null,
      actorType: "system",
      actorId: null,
      action: "eligibility_denied",
    });
    return { available: false, message: GENERIC_UNAVAILABLE };
  }

  const driver = matches[0];
  if (driver.deletedAt || !isEligibleDriverStatus(driver.status)) {
    await store.audit({
      driverId: driver.id,
      cycleId: null,
      actorType: "system",
      actorId: null,
      action: "eligibility_denied",
    });
    return { available: false, message: GENERIC_UNAVAILABLE };
  }

  const { cycle } = await store.ensureProfileAndOpenCycle(driver);
  if (!cycleIsOpen(cycle.status)) {
    return { available: false, message: GENERIC_UNAVAILABLE };
  }

  const token = createOpaqueToken();
  const secret = getSessionSecret();
  const session = await store.createSession({
    driverId: driver.id,
    cycleId: cycle.id,
    tokenHash: hashToken(token, secret),
    expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
    ipHash: input.ip ? hashIp(input.ip, secret) : null,
  });

  const previousDraft = await store.getLatestDraftByCycle(cycle.id);
  const previousAnswers = previousDraft?.answers ?? {};
  const resumeAnswers =
    cycle.status === "REOPENED" || isPhase1Placeholder(previousAnswers) ? {} : previousAnswers;

  await store.saveDraft({
    sessionId: session.id,
    cycleId: cycle.id,
    driverId: driver.id,
    answers: resumeAnswers,
    completionPct: resumeAnswers === previousAnswers ? previousDraft?.completionPct ?? 0 : 0,
    updatedAt: new Date().toISOString(),
  });

  await store.audit({
    driverId: driver.id,
    cycleId: cycle.id,
    actorType: "public_session",
    actorId: session.id,
    action: "session_started",
  });

  return { available: true, token };
}

export async function resolveSession(token: string | undefined | null) {
  if (!token) return { ok: false as const, reason: "missing" as const };
  const store = getProfileStore();
  const session = await store.getSessionByHash(hashToken(token, getSessionSecret()));
  if (!session) return { ok: false as const, reason: "invalid" as const };
  if (session.invalidatedAt) return { ok: false as const, reason: "invalid" as const };
  if (new Date(session.expiresAt).getTime() <= Date.now()) {
    return { ok: false as const, reason: "expired" as const };
  }

  const cycle = await store.getCycle(session.cycleId);
  if (!cycle || !cycleIsOpen(cycle.status)) {
    return { ok: false as const, reason: "invalid" as const };
  }

  await store.touchSession(session.id);
  return { ok: true as const, session, cycle };
}

export async function saveDraft(
  token: string | undefined,
  answers: Record<string, unknown>,
  completionPct = 0,
  revision?: number
) {
  const resolved = await resolveSession(token);
  if (!resolved.ok) return resolved;
  const store = getProfileStore();
  const existing = await store.getDraftBySession(resolved.session.id);
  const existingRevision =
    existing && typeof existing.answers.revision === "number" ? existing.answers.revision : 0;
  if (typeof revision === "number" && revision < existingRevision) {
    return { ok: false as const, reason: "stale" as const };
  }

  const validated = validateDraft({
    ...answers,
    revision: typeof revision === "number" ? revision : existingRevision + 1,
  });

  await store.saveDraft({
    sessionId: resolved.session.id,
    cycleId: resolved.cycle.id,
    driverId: resolved.session.driverId,
    answers: validated.answers as unknown as Record<string, unknown>,
    completionPct: validated.completionPct,
    updatedAt: new Date().toISOString(),
  });
  return {
    ok: true as const,
    revision: validated.answers.revision,
    completionPct: validated.completionPct,
  };
}

export async function loadDraft(token: string | undefined) {
  const resolved = await resolveSession(token);
  if (!resolved.ok) return resolved;
  const store = getProfileStore();
  const draft = await store.getDraftBySession(resolved.session.id);
  const validated = validateDraft(draft?.answers ?? {});
  return {
    ok: true as const,
    answers: validated.answers as unknown as Record<string, unknown>,
    completionPct: draft?.completionPct ?? validated.completionPct,
  };
}

export async function submitQuestionnaire(
  token: string | undefined,
  answers: Record<string, unknown>,
  idempotencyKey: string,
  completionPct = 0
) {
  const resolved = await resolveSession(token);
  if (!resolved.ok) return resolved;
  const validated = validateSubmission(answers);
  if (!validated.ok) {
    return { ok: false as const, reason: "incomplete" as const, errors: validated.errors };
  }
  const store = getProfileStore();
  try {
    await store.submit({
      session: resolved.session,
      answers: validated.answers as unknown as Record<string, unknown>,
      completionPct: validated.completionPct,
      idempotencyKey,
    });
    return { ok: true as const };
  } catch (error) {
    const message = error instanceof Error ? error.message : "submit_failed";
    if (message === "already_submitted") return { ok: false as const, reason: "submitted" as const };
    if (message === "invalid_session") return { ok: false as const, reason: "invalid" as const };
    throw error;
  }
}

export async function reopenQuestionnaire(input: {
  driverId: string;
  adminUserId: string;
  reason?: string;
}) {
  const store = getProfileStore();
  return store.reopen(input);
}

export async function markQuestionnaireReviewed(input: {
  driverId: string;
  adminUserId: string;
}) {
  const store = getProfileStore();
  await store.markReviewed(input);
}

export async function addQuestionnaireAdminNote(input: {
  driverId: string;
  cycleId?: string | null;
  note: string;
  adminUserId: string;
}) {
  const store = getProfileStore();
  const profile = await store.getAdminProfile(input.driverId);
  const cycleId =
    input.cycleId ??
    profile?.submissions[0]?.cycleId ??
    null;
  return store.addAdminNote({
    driverId: input.driverId,
    cycleId,
    note: input.note,
    adminUserId: input.adminUserId,
  });
}
