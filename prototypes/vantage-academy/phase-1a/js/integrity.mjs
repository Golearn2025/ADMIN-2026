const REVIEW_RULES = {
  s01: ["share_if_insists", "share_and_invite"],
  s02: ["always", "occasionally", "when_requested"],
  s03: ["accept_direct"],
  s04: ["accept_cash", "accept_if_unrecorded"],
  s05: ["give_card_if_asked", "give_card_and_follow_up"],
};

export function evaluateIntegrityReview(integrityAnswers) {
  const reasons = [];
  for (const [scenarioId, flagged] of Object.entries(REVIEW_RULES)) {
    const choice = integrityAnswers?.[scenarioId]?.choice ?? integrityAnswers?.[scenarioId];
    if (flagged.includes(choice)) reasons.push(scenarioId);
  }
  return {
    requiresReview: reasons.length > 0,
    scenarioIds: reasons,
    automaticRejection: false,
    automaticSuspension: false,
    automaticDispatchRestriction: false,
  };
}

export function integrityStatusLabel(review, submitted) {
  if (!submitted) return "Not submitted";
  return review?.requiresReview ? "Requires review" : "No indicator";
}
