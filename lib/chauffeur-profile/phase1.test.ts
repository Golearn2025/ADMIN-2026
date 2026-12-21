import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { hashToken } from "./crypto";
import { resetRateLimitForTests, consumeRateLimit } from "./rate-limit";
import {
  loadDraft,
  reopenQuestionnaire,
  resolveSession,
  saveDraft,
  startQuestionnaire,
  submitQuestionnaire,
} from "./service";
import { setProfileStoreForTests } from "./store";
import { createMemoryStore, SYNTHETIC_DRIVERS } from "./store/memory";
import { completeQuestionnaireFixture } from "./questionnaire/fixtures";
import { GENERIC_UNAVAILABLE } from "./types";

const COMPLETE_ANSWERS = completeQuestionnaireFixture() as unknown as Record<string, unknown>;

process.env.CHAUFFEUR_SESSION_SECRET = "phase1-test-secret";
process.env.CHAUFFEUR_PROFILE_DATA_MODE = "memory";

function freshStore() {
  const store = createMemoryStore(SYNTHETIC_DRIVERS);
  setProfileStoreForTests(store);
  return store;
}

describe("Phase 1 chauffeur profile", () => {
  beforeEach(() => {
    resetRateLimitForTests();
    freshStore();
  });

  it("allows an eligible registered driver", async () => {
    const result = await startQuestionnaire({
      email: " Eligible.Draft@example.test ",
      ip: "127.0.0.1",
    });
    assert.equal(result.available, true);
    assert.ok(result.token);
  });

  it("returns a generic denial for an unknown email", async () => {
    const result = await startQuestionnaire({
      email: "unknown.person@example.test",
      ip: "127.0.0.1",
    });
    assert.deepEqual(result, { available: false, message: GENERIC_UNAVAILABLE });
  });

  it("blocks a suspended driver with the generic message", async () => {
    const result = await startQuestionnaire({
      email: "suspended.driver@example.test",
      ip: "127.0.0.1",
    });
    assert.deepEqual(result, { available: false, message: GENERIC_UNAVAILABLE });
  });

  it("blocks a previously submitted questionnaire", async () => {
    const started = await startQuestionnaire({
      email: "eligible.approved@example.test",
      ip: "127.0.0.1",
    });
    assert.equal(started.available, true);
    const submitted = await submitQuestionnaire(started.token, COMPLETE_ANSWERS, "idem-1");
    assert.equal(submitted.ok, true);

    const again = await startQuestionnaire({
      email: "eligible.approved@example.test",
      ip: "127.0.0.1",
    });
    assert.deepEqual(again, { available: false, message: GENERIC_UNAVAILABLE });
  });

  it("prevents duplicate submission on the same session", async () => {
    const started = await startQuestionnaire({
      email: "eligible.pending@example.test",
      ip: "127.0.0.1",
    });
    const first = await submitQuestionnaire(started.token, COMPLETE_ANSWERS, "dup-1");
    const second = await submitQuestionnaire(started.token, COMPLETE_ANSWERS, "dup-2");
    assert.equal(first.ok, true);
    assert.equal(second.ok, false);
  });

  it("prevents concurrent submissions", async () => {
    const started = await startQuestionnaire({
      email: "eligible.draft@example.test",
      ip: "127.0.0.1",
    });
    const [a, b] = await Promise.all([
      submitQuestionnaire(started.token, COMPLETE_ANSWERS, "con-a"),
      submitQuestionnaire(started.token, COMPLETE_ANSWERS, "con-b"),
    ]);
    const successes = [a, b].filter((row) => row.ok).length;
    assert.equal(successes, 1);
  });

  it("rejects an expired questionnaire session", async () => {
    const store = freshStore();
    const started = await startQuestionnaire({
      email: "eligible.draft@example.test",
      ip: "127.0.0.1",
    });
    const session = store.state.sessions[0];
    session.expiresAt = new Date(Date.now() - 1000).toISOString();
    const resolved = await resolveSession(started.token);
    assert.equal(resolved.ok, false);
    if (!resolved.ok) assert.equal(resolved.reason, "expired");
  });

  it("rejects an invalid session", async () => {
    const resolved = await resolveSession("not-a-real-token");
    assert.equal(resolved.ok, false);
  });

  it("allows Admin reopening and preserves submission history", async () => {
    const store = freshStore();
    const started = await startQuestionnaire({
      email: "eligible.approved@example.test",
      ip: "127.0.0.1",
    });
    await submitQuestionnaire(started.token, COMPLETE_ANSWERS, "hist-1");
    const driverId = "33333333-3333-4333-8333-333333333333";
    const before = await store.listSubmissions(driverId);
    assert.equal(before.length, 1);

    await reopenQuestionnaire({
      driverId,
      adminUserId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01",
      reason: "Admin requested a new cycle",
    });

    const afterReopen = await store.listSubmissions(driverId);
    assert.equal(afterReopen.length, 1);
    assert.equal(store.state.reopenHistory.length, 1);

    const restarted = await startQuestionnaire({
      email: "eligible.approved@example.test",
      ip: "127.0.0.1",
    });
    assert.equal(restarted.available, true);
    await submitQuestionnaire(restarted.token, COMPLETE_ANSWERS, "hist-2");
    const history = await store.listSubmissions(driverId);
    assert.equal(history.length, 2);
  });

  it("does not expose drafts across emails or after submission", async () => {
    const first = await startQuestionnaire({
      email: "eligible.draft@example.test",
      ip: "127.0.0.1",
    });
    await saveDraft(first.token, { q01: { value: "years_5_9" }, secret: "keep-private" }, 20);

    const other = await startQuestionnaire({
      email: "eligible.pending@example.test",
      ip: "127.0.0.1",
    });
    const otherDraft = await loadDraft(other.token);
    assert.equal(otherDraft.ok, true);
    if (otherDraft.ok) {
      assert.equal("secret" in otherDraft.answers, false);
      assert.equal((otherDraft.answers.q01 as { value?: string } | undefined)?.value, undefined);
    }

    const ownDraft = await loadDraft(first.token);
    assert.equal(ownDraft.ok, true);
    if (ownDraft.ok) {
      assert.equal((ownDraft.answers.q01 as { value?: string }).value, "years_5_9");
      assert.equal("secret" in ownDraft.answers, false);
    }

    await submitQuestionnaire(first.token, COMPLETE_ANSWERS, "priv-1");
    const afterSubmit = await loadDraft(first.token);
    assert.equal(afterSubmit.ok, false);
  });

  it("rate limits repeated eligibility attempts", () => {
    for (let i = 0; i < 8; i += 1) {
      assert.equal(consumeRateLimit("test-ip").allowed, true);
    }
    assert.equal(consumeRateLimit("test-ip").allowed, false);
  });

  it("hashes session tokens rather than storing them in clear text", async () => {
    const store = freshStore();
    const started = await startQuestionnaire({
      email: "eligible.draft@example.test",
      ip: "127.0.0.1",
    });
    assert.ok(started.token);
    assert.equal(store.state.sessions[0].tokenHash, hashToken(started.token!, "phase1-test-secret"));
    assert.notEqual(store.state.sessions[0].tokenHash, started.token);
  });

  it("exposes Admin summaries without returning them from public start", async () => {
    const store = freshStore();
    const started = await startQuestionnaire({
      email: "eligible.draft@example.test",
      ip: "127.0.0.1",
    });
    assert.equal("driverId" in started, false);
    const adminRows = await store.listAdminProfiles();
    assert.ok(adminRows.some((row) => row.email === "eligible.draft@example.test"));
  });
});
