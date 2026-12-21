import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { completeQuestionnaireFixture } from "./questionnaire/fixtures";
import { collectRateSamples } from "./scoring/insights";
import { buildIntelligenceSnapshot } from "./scoring/snapshot";
import { computeInternalScores } from "./scoring/v1";

describe("Phase 4 chauffeur scoring", () => {
  it("scores a complete self-declared profile without using requested rates", () => {
    const answers = completeQuestionnaireFixture();
    const lowRates = computeInternalScores(answers, 100);
    const highRates = computeInternalScores(
      {
        ...answers,
        q17: {
          ...answers.q17,
          ratesByCategory: {
            luxury: {
              heathrow_central_london: 25000,
              hourly_rate: 18000,
            },
          },
        },
      },
      100
    );

    assert.equal(lowRates.evidenceLevel, "self_declared");
    assert.ok(lowRates.scores.overall_compatibility > 0);
    assert.equal(lowRates.scores.overall_compatibility, highRates.scores.overall_compatibility);
    assert.equal(lowRates.scores.commercial_profile, highRates.scores.commercial_profile);
    assert.ok(lowRates.scores.london_knowledge > 0);
  });

  it("projects languages, location ratings and rates, ignoring blank amounts", () => {
    const snapshot = buildIntelligenceSnapshot(completeQuestionnaireFixture(), 100);
    assert.equal(snapshot.languages.length, 2);
    assert.ok(snapshot.locationScores.some((row) => row.areaCode === "central_london" && row.score === 5));
    assert.ok(snapshot.rates.some((row) => row.rateType === "heathrow_central_london" && row.amountGbp === 95));
    assert.equal(
      snapshot.rates.some((row) => row.rateType === "gatwick_central_london"),
      false
    );
  });

  it("computes medians from submitted rates only", () => {
    const first = completeQuestionnaireFixture();
    const second = completeQuestionnaireFixture();
    second.q17 = {
      vehicleCategoryIds: ["luxury"],
      ratesByCategory: {
        luxury: { heathrow_central_london: 11500, hourly_rate: 6500 },
      },
      vatRegistered: true,
    };
    const rows = collectRateSamples([first, second]);
    const heathrow = rows.find(
      (row) => row.vehicleCategoryId === "luxury" && row.rateType === "heathrow_central_london"
    );
    assert.equal(heathrow?.count, 2);
    assert.equal(heathrow?.medianGbp, 105);
    assert.equal(heathrow?.minGbp, 95);
    assert.equal(heathrow?.maxGbp, 115);
  });
});
