import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { QUESTIONS, QUESTIONNAIRE_SECTIONS } from "../questions";
import { QUESTIONNAIRE_VERSION } from "../types";
import {
  INTEGRITY_SCENARIOS_V2,
  PROFILING_QUESTION_COUNT,
  QUESTIONS_V2,
  QUESTIONNAIRE_V2_ACTIVE_IN_PRODUCTION,
  V1_TO_V2_MAPPING,
  canAutoConvert,
  prefillV2FromV1,
  requestedRatesDeterminePayout,
  selfDeclaredScoresAffectEligibility,
  validateV2Draft,
} from "./index";

describe("Professional Profile V2 definitions", () => {
  it("keeps V1 as the live questionnaire version", () => {
    assert.equal(QUESTIONNAIRE_VERSION, "v1");
    assert.equal(QUESTIONS.length, 20);
    assert.equal(QUESTIONNAIRE_SECTIONS.length, 4);
  });

  it("defines 30 profiling questions and five integrity scenarios", () => {
    assert.equal(PROFILING_QUESTION_COUNT, 30);
    assert.equal(QUESTIONS_V2.filter((question) => question.number.startsWith("Q") && question.id !== "q25_detail").length, 30);
    assert.equal(INTEGRITY_SCENARIOS_V2.length, 5);
    assert.equal(QUESTIONNAIRE_V2_ACTIVE_IN_PRODUCTION, false);
  });

  it("does not auto-convert answers whose meaning changed", () => {
    assert.equal(canAutoConvert("q24"), false);
    assert.equal(canAutoConvert("q21"), false);
    assert.equal(canAutoConvert("q25"), false);
    const draft = prefillV2FromV1({
      q01: { value: "years_5_9" },
      q08: { values: { central_london: 4, commercial_airports: 5, private_aviation_fbo: 3 } },
    });
    assert.deepEqual(draft.q01, { value: "years_5_9" });
    assert.equal((draft.q08 as { values: Record<string, number> }).values.commercial_airports, undefined);
    assert.equal(draft.q24, undefined);
    assert.equal(draft.q21, undefined);
  });

  it("keeps requested rates informational and self-declared scores non-operational", () => {
    assert.equal(requestedRatesDeterminePayout(), false);
    assert.equal(selfDeclaredScoresAffectEligibility(), false);
  });

  it("rejects a V2 draft that claims rates determine payout", () => {
    const result = validateV2Draft({ q17: { determinesPayout: true } });
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((error) => error.includes("payout")));
  });

  it("includes optional interests and conditional corporate detail", () => {
    const interests = QUESTIONS_V2.find((question) => question.id === "q29");
    const detail = QUESTIONS_V2.find((question) => question.id === "q25_detail");
    assert.equal(interests?.required, false);
    assert.equal(detail?.visibleWhen?.questionId, "q25");
    assert.ok(V1_TO_V2_MAPPING.some((row) => row.v2Id === "q17" && row.action === "KEEP_EXTEND"));
  });
});
