import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { QUESTIONS } from "./questionnaire/questions";
import { completeQuestionnaireFixture } from "./questionnaire/fixtures";
import {
  isQuestionComplete,
  sanitiseDraft,
  validateDraft,
  validateSubmission,
} from "./questionnaire/validation";
import {
  loadDraft,
  reopenQuestionnaire,
  saveDraft,
  startQuestionnaire,
  submitQuestionnaire,
} from "./service";
import { setProfileStoreForTests } from "./store";
import { createMemoryStore, SYNTHETIC_DRIVERS } from "./store/memory";

process.env.CHAUFFEUR_SESSION_SECRET = "phase2-test-secret";
process.env.CHAUFFEUR_PROFILE_DATA_MODE = "memory";

function freshStore() {
  const store = createMemoryStore(SYNTHETIC_DRIVERS);
  setProfileStoreForTests(store);
  return store;
}

describe("Phase 2 chauffeur questionnaire", () => {
  beforeEach(() => {
    freshStore();
  });

  it("defines exactly 20 numbered questions across four sections", () => {
    assert.equal(QUESTIONS.length, 20);
    assert.deepEqual(
      QUESTIONS.map((question) => question.number),
      Array.from({ length: 20 }, (_, index) => index + 1)
    );
    assert.equal(new Set(QUESTIONS.map((question) => question.sectionId)).size, 4);
    assert.equal(QUESTIONS.find((question) => question.number === 12)?.id, "q12");
    assert.equal(QUESTIONS.find((question) => question.number === 13)?.id, "q13");
  });

  it("accepts a complete synthetic questionnaire and rejects an empty submission", () => {
    const complete = validateSubmission(completeQuestionnaireFixture());
    assert.equal(complete.ok, true);
    assert.equal(complete.completionPct, 100);

    const empty = validateSubmission({});
    assert.equal(empty.ok, false);
    assert.ok(empty.errors.length >= 20);
  });

  it("enforces max-three, exclusive none, other text and ranked priorities", () => {
    const draft = sanitiseDraft({
      q04: { values: ["airport_transfers", "corporate_travel", "weddings", "sightseeing"] },
      q02: { values: ["blacklane", "none"] },
      q06: { values: ["other"] },
      q20: { ranked: ["fast_payments", "fast_payments", "premium_clientele"] },
    });
    assert.deepEqual(draft.q04?.values, ["airport_transfers", "corporate_travel", "weddings"]);
    assert.deepEqual(draft.q02?.values, ["none"]);
    assert.equal(isQuestionComplete(QUESTIONS[5], draft), false);
    assert.deepEqual(draft.q20?.ranked, ["fast_payments", "premium_clientele"]);
  });

  it("requires a visible minimum length for the free-text answer", () => {
    const question = QUESTIONS.find((item) => item.id === "q10");
    assert.equal(question?.minLength, 20);
    const short = sanitiseDraft({ q10: { text: "Too short" } });
    assert.equal(isQuestionComplete(question!, short), false);
    const enough = sanitiseDraft({
      q10: { text: "I prepare every journey carefully and remain discreet." },
    });
    assert.equal(isQuestionComplete(question!, enough), true);
  });

  it("accepts industry rates without requiring every price field", () => {
    const question = QUESTIONS.find((item) => item.id === "q17");
    const draft = sanitiseDraft({
      q17: {
        ratePreference: "industry",
        vatRegistered: false,
      },
    });
    assert.equal(draft.q17?.ratePreference, "industry");
    assert.equal(isQuestionComplete(question!, draft), true);
  });

  it("stores rates as integer pence and does not treat blanks as zero", () => {
    const draft = sanitiseDraft({
      q17: {
        vehicleCategoryIds: ["luxury"],
        vatRegistered: false,
        ratesByCategory: {
          luxury: {
            heathrow_central_london: 9500,
            hourly_rate: "",
            additional_mileage: null,
          },
        },
      },
    });
    assert.equal(draft.q17?.ratesByCategory?.luxury.heathrow_central_london, 9500);
    assert.equal(draft.q17?.ratesByCategory?.luxury.hourly_rate, null);
    assert.equal(draft.q17?.ratesByCategory?.luxury.additional_mileage, null);
  });

  it("rejects incomplete final submissions through the service", async () => {
    const started = await startQuestionnaire({
      email: "eligible.draft@example.test",
      ip: "127.0.0.1",
    });
    const result = await submitQuestionnaire(started.token, { q01: { value: "years_5_9" } }, "empty-1");
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.reason, "incomplete");
  });

  it("resumes in-progress answers on a new session and hides previous completed cycles", async () => {
    const first = await startQuestionnaire({
      email: "eligible.approved@example.test",
      ip: "127.0.0.1",
    });
    await saveDraft(first.token, { q01: { value: "years_10_14" }, currentQuestion: 2 }, 5, 1);

    const resumed = await startQuestionnaire({
      email: "eligible.approved@example.test",
      ip: "127.0.0.1",
    });
    const draft = await loadDraft(resumed.token);
    assert.equal(draft.ok, true);
    if (draft.ok) {
      assert.equal((draft.answers.q01 as { value?: string }).value, "years_10_14");
    }

    await submitQuestionnaire(resumed.token, completeQuestionnaireFixture() as unknown as Record<string, unknown>, "p2-1");
    await reopenQuestionnaire({
      driverId: "33333333-3333-4333-8333-333333333333",
      adminUserId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01",
      reason: "Phase 2 reopen",
    });
    const afterReopen = await startQuestionnaire({
      email: "eligible.approved@example.test",
      ip: "127.0.0.1",
    });
    const fresh = await loadDraft(afterReopen.token);
    assert.equal(fresh.ok, true);
    if (fresh.ok) {
      assert.equal((fresh.answers.q01 as { value?: string } | undefined)?.value, undefined);
    }
  });

  it("allows draft validation to remain incomplete", () => {
    const draft = validateDraft({ q01: { value: "years_1_2" } });
    assert.equal(draft.ok, true);
    assert.ok(draft.completionPct < 100);
  });

  it("normalises UK postcode districts and extracts them from full postcodes", () => {
    const draft = sanitiseDraft({ q11: { town: "London", postcodeDistrict: "sw1a" } });
    assert.equal(draft.q11?.postcodeDistrict, "SW1A");
    const fromFull = sanitiseDraft({ q11: { town: "Harrow", postcodeDistrict: "HA85QR" } });
    assert.equal(fromFull.q11?.postcodeDistrict, "HA8");
    const spaced = sanitiseDraft({ q11: { town: "Harrow", postcodeDistrict: "HA8 5QR" } });
    assert.equal(spaced.q11?.postcodeDistrict, "HA8");
    const complete = validateSubmission({
      ...completeQuestionnaireFixture(),
      q11: { town: "Harrow", postcodeDistrict: "HA85QR" },
    });
    assert.equal(complete.ok, true);
    assert.equal(complete.answers.q11?.postcodeDistrict, "HA8");
  });
});
