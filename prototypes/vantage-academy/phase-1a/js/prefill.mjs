const KEEP_IDS = ["q01", "q02", "q03", "q04", "q05", "q06", "q07", "q08", "q09", "q10", "q11", "q12", "q13", "q14", "q15", "q16", "q17", "q18", "q19", "q20"];

export function prefillFromV1(v1Answers = {}) {
  const answers = {};
  for (const id of KEEP_IDS) {
    if (v1Answers[id] !== undefined) answers[id] = structuredClone(v1Answers[id]);
  }
  if (answers.q17?.ratePreference === "industry") {
    answers.q17 = { ...answers.q17, ratePreference: "operator" };
  }
  if (Array.isArray(v1Answers.q09) && v1Answers.q09.includes("pa_coordination") && !answers.q25) {
    answers.q25 = "occasional";
  }
  if (Array.isArray(v1Answers.q09) && v1Answers.q09.includes("multi_vehicle") && !answers.q26) {
    answers.q26 = "assisted";
  }
  if (answers.q08) {
    const london = { ...answers.q08 };
    delete london.commercial_airports;
    delete london.private_aviation_fbo;
    answers.q08 = london;
  }
  return answers;
}

export function missingV2Fields(answers) {
  const requiredNew = ["q21", "q22", "q23", "q24", "q25", "q26", "q27", "q28", "q30"];
  return requiredNew.filter((id) => answers?.[id] == null);
}
