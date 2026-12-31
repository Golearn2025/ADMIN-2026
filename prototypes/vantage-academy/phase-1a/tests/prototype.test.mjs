import test from "node:test";
import assert from "node:assert/strict";
import { QUESTIONS, INTEGRITY_SCENARIOS, V1_RATE_FIELD_IDS, RATE_GROUPS, AIRPORT_LOCATIONS } from "../js/definitions.mjs";
import { isQuestionVisible } from "../js/conditions.mjs";
import { parsePoundsToPence, deriveFromHourly, ratesStatus } from "../js/rates.mjs";
import { evaluateIntegrityReview } from "../js/integrity.mjs";
import { isAnswerComplete, integrityComplete, normalisePostcodeDistrict } from "../js/validation.mjs";
import { prefillFromV1, missingV2Fields } from "../js/prefill.mjs";
import { EXISTING_V1_PARTIAL, createSeedState } from "../js/mock-data.mjs";
import { applyDriverSubmission, loadState, resetState } from "../js/store.mjs";
import { AIRPORT_GROUPS, RATE_PRESENTATION, estimatedMinutes, formatRequestedRate, profileProgress } from "../js/presentation.mjs";
import { formatAnswer, humanLabel } from "../js/labels.mjs";
import { ACADEMY_LESSONS, ACADEMY_MEDIA, lessonById, mediaById } from "../js/academy-content.mjs";
import { academyProgress, assessPractice, completeLesson, defaultAcademyState } from "../js/academy-assessment.mjs";
import { readFileSync, existsSync } from "node:fs";

test("v2 has 30 main questions plus conditional detail", () => {
  const main = QUESTIONS.filter((question) => question.id !== "q25_detail");
  assert.equal(main.length, 30);
});

test("stable v1 identifiers remain", () => {
  for (const id of ["q01", "q02", "q03", "q04", "q05", "q06", "q07", "q08", "q09", "q10", "q17", "q20"]) {
    assert.ok(QUESTIONS.some((question) => question.id === id));
  }
});

test("conditional EA detail stays hidden without experience", () => {
  const question = QUESTIONS.find((item) => item.id === "q25_detail");
  assert.equal(isQuestionVisible(question, { q25: "no_experience" }), false);
  assert.equal(isQuestionVisible(question, { q25: "regular" }), true);
});

test("optional hobbies do not block completion", () => {
  const question = QUESTIONS.find((item) => item.id === "q29");
  assert.equal(question.required, false);
  assert.equal(isAnswerComplete(question, {}), true);
});

test("rates convert to pence and derive hourly packages", () => {
  assert.equal(parsePoundsToPence("45.50"), 4550);
  const derived = deriveFromHourly({}, 5000);
  assert.equal(derived.additional_hour, 5000);
  assert.equal(derived.half_day_5_hours, 25000);
  assert.equal(derived.full_day_10_hours, 50000);
});

test("v1 rate fields remain available", () => {
  const ids = RATE_GROUPS.flatMap((group) => (group.fields ?? []).map((field) => field.id));
  for (const id of V1_RATE_FIELD_IDS) assert.ok(ids.includes(id));
});

test("operator rates do not require individual prices", () => {
  const question = QUESTIONS.find((item) => item.id === "q17");
  assert.equal(isAnswerComplete(question, { q17: { ratePreference: "operator", vatRegistered: false } }), true);
  assert.equal(ratesStatus({ ratePreference: "operator" }), "Operator rates");
});

test("integrity review flags concerns without automatic sanctions", () => {
  const review = evaluateIntegrityReview({
    s01: { choice: "share_and_invite" },
    s02: { choice: "never" },
    s03: { choice: "decline_and_report" },
    s04: { choice: "contact_dispatch" },
    s05: { choice: "share_vl_details" },
  });
  assert.equal(review.requiresReview, true);
  assert.equal(review.automaticRejection, false);
  assert.equal(review.automaticSuspension, false);
  assert.equal(review.automaticDispatchRestriction, false);
});

test("integrity completion requires all five scenarios", () => {
  assert.equal(integrityComplete(INTEGRITY_SCENARIOS, { s01: { choice: "decline_and_direct_vl" } }), false);
});

test("postcode district normalisation", () => {
  assert.equal(normalisePostcodeDistrict("HA8 5QR"), "HA8");
});

test("existing v1 profile prefills keep fields and leaves new fields missing", () => {
  const answers = prefillFromV1(EXISTING_V1_PARTIAL);
  assert.equal(answers.q01, "years_5_9");
  assert.equal(answers.q17.ratePreference, "operator");
  assert.equal(answers.q08.commercial_airports, undefined);
  assert.ok(missingV2Fields(answers).includes("q21"));
});

test("mock admin dataset has 18 fictional chauffeurs", () => {
  assert.equal(createSeedState().chauffeurs.length, 18);
});

test("driver submission updates local admin state only", () => {
  resetState("new");
  const state = loadState();
  applyDriverSubmission({
    ...state.driverSession,
    answers: { q01: "years_3_4", q17: { ratePreference: "operator", vatRegistered: false } },
    integrity: { s01: { choice: "decline_and_direct_vl" } },
    integrityReview: evaluateIntegrityReview({ s01: { choice: "decline_and_direct_vl" } }),
  });
  const next = loadState();
  assert.equal(next.driverSession.submitted, true);
  assert.ok(next.chauffeurs.some((row) => row.id === "ch-new" && row.profileStatus === "submitted"));
});

test("requested rates use professional GBP formatting", () => {
  assert.equal(formatRequestedRate("hourly_rate", 5000), "£50.00 / hour");
  assert.equal(formatRequestedRate("standard_rate_per_mile", 300), "£3.00 / mile");
  assert.equal(formatRequestedRate("half_day_5_hours", 25000), "£250.00 / 5 hours");
  assert.equal(parsePoundsToPence("£45.50"), 4550);
});

test("admin labels stay human readable", () => {
  assert.equal(humanLabel("requires_review"), "Requires review");
  assert.equal(humanLabel("years_5_9"), "5–9 years");
  assert.equal(formatAnswer("q01", { q01: "years_5_9" }), "5–9 years");
});

test("progress estimate uses remaining required items", () => {
  const progress = profileProgress({ answers: {}, integrity: {} });
  assert.equal(progress.percent, 0);
  assert.ok(estimatedMinutes({ answers: {}, integrity: {} }) > 0);
});

test("rate editor groups and airport groups stay complete", () => {
  assert.deepEqual(RATE_PRESENTATION.map((block) => block.label), [
    "Airport Transfers",
    "Hourly Services",
    "Half Day & Full Day",
    "Mileage",
    "Additional Charges",
    "Special Conditions",
  ]);
  const grouped = AIRPORT_GROUPS.flatMap((group) => group.locationIds);
  assert.equal(new Set(grouped).size, grouped.length);
  for (const location of AIRPORT_LOCATIONS) assert.ok(grouped.includes(location.id));
});

test("review seed keeps declared experience aligned with answers", () => {
  const row = createSeedState().chauffeurs.find((item) => item.id === "ch-05");
  assert.equal(row.experience, row.answers.q21);
  assert.equal(row.answers.q06.selected[0], "advanced_driving");
});

test("driver themes share semantic tokens", () => {
  const css = readFileSync(new URL("../css/driver.css", import.meta.url), "utf8");
  assert.match(css, /concept-a/);
  assert.match(css, /concept-b/);
  assert.match(css, /--vl-bg/);
  assert.match(css, /safe-area-inset-bottom/);
  assert.match(css, /details\.block > summary::after/);
  assert.match(css, /#f3eee4/);
});

test("rate groups and availability keep short mobile labels", () => {
  const driver = readFileSync(new URL("../driver/driver.mjs", import.meta.url), "utf8");
  assert.match(driver, /Not started/);
  assert.doesNotMatch(driver, /Open to enter amounts/);
  assert.match(driver, /Usual availability:/);
  assert.match(driver, /day-strip/);
  const adminCss = readFileSync(new URL("../css/admin.css", import.meta.url), "utf8");
  assert.match(adminCss, /\.modal-panel textarea/);
  assert.match(adminCss, /overflow-x: auto/);
  assert.match(adminCss, /max-width: 900px/);
  const driverCss = readFileSync(new URL("../css/driver.css", import.meta.url), "utf8");
  assert.match(driverCss, /welcome-dock/);
  assert.match(driverCss, /vehicle-chips/);
  assert.match(driverCss, /complete-dock/);
  assert.match(driver, /start-dock/);
  assert.match(driver, /complete-dock/);
  assert.match(driver, /section-jump/);
  assert.match(driverCss, /concept-b/);
});

test("visual review gallery lists redesigned screens", () => {
  const gallery = readFileSync(new URL("../gallery/index.html", import.meta.url), "utf8");
  for (const heading of ["Approved reference", "My Academy", "VIP discretion", "Interactive practice", "Correct answer", "Incorrect answer", "Driver Mobile", "Driver Desktop", "Admin Mobile", "Admin Desktop", "Before and After"]) {
    assert.match(gallery, new RegExp(heading));
  }
  assert.match(gallery, /http:\/\/127\.0\.0\.1:4173\//);
  assert.match(gallery, /http:\/\/127\.0\.0\.1:4173\/driver\//);
  assert.match(gallery, /http:\/\/127\.0\.0\.1:4173\/admin\//);
  assert.match(gallery, /academy-home/);
  assert.match(gallery, /academy-lesson/);
  assert.match(gallery, /academy-practice/);
});

test("academy practice stays separate from diagnostic integrity", () => {
  const lesson = lessonById("vip-discretion");
  assert.equal(lesson.practice.answers.length, 3);
  assert.equal(assessPractice("vip-discretion", "request_through_vl").correct, true);
  assert.equal(assessPractice("vip-discretion", "give_card").correct, false);
  assert.match(assessPractice("vip-discretion", "send_dates").body, /Vantage Lane/);
  const integrity = readFileSync(new URL("../driver/driver.mjs", import.meta.url), "utf8");
  assert.match(integrity, /There is no score shown here/);
  assert.doesNotMatch(integrity, /correct answer/i);
});

test("academy progress updates only after successful completion", () => {
  const start = defaultAcademyState();
  assert.equal(academyProgress(start).label, "8 of 25 lessons");
  assert.equal(academyProgress(start).percent, 32);
  assert.equal(assessPractice("vip-discretion", "give_card").correct, false);
  assert.equal(academyProgress(start).completed, 8);
  const done = completeLesson(start, "vip-discretion");
  assert.equal(academyProgress(done).completed, 9);
  assert.equal(completeLesson(done, "vip-discretion").completedCount, 9);
});

test("optional academy media and local brand assets exist", () => {
  assert.equal(mediaById(null), null);
  assert.ok(ACADEMY_LESSONS.some((lesson) => lesson.mediaId === null));
  assert.ok(existsSync(new URL("../assets/fonts/Manrope-Variable.ttf", import.meta.url)));
  assert.ok(existsSync(new URL("../assets/vantage-lane-monogram.png", import.meta.url)));
  assert.ok(existsSync(new URL(`../assets/photos/selected/01-welcome.jpg`, import.meta.url)));
  assert.ok(existsSync(new URL("../assets/reference/00-approved-layout.png", import.meta.url)));
  assert.ok(existsSync(new URL("../assets/reference/01-chauffeur-candidate.png", import.meta.url)));
  assert.ok(existsSync(new URL("../assets/reference/02-interior-candidate.png", import.meta.url)));
  assert.ok(existsSync(new URL("../review/compare-1-my-academy.png", import.meta.url)));
  assert.ok(ACADEMY_MEDIA.welcome.alt.length > 12);
  const css = readFileSync(new URL("../css/concept-c.css", import.meta.url), "utf8");
  assert.match(css, /Manrope/);
  assert.match(css, /#faf9f7/);
  assert.match(css, /#dfc18a/);
  const driver = readFileSync(new URL("../driver/driver.mjs", import.meta.url), "utf8");
  assert.match(driver, /concept-c/);
  assert.match(driver, /academy-home/);
  assert.doesNotMatch(driver, /supabase/i);
});

test("academy navigation, retry and resume stay in local prototype state", () => {
  const ui = readFileSync(new URL("../js/academy-ui.mjs", import.meta.url), "utf8");
  const store = readFileSync(new URL("../js/store.mjs", import.meta.url), "utf8");
  const definitions = readFileSync(new URL("../js/definitions.mjs", import.meta.url), "utf8");
  assert.match(ui, /academy-home/);
  assert.match(ui, /academy-lesson/);
  assert.match(ui, /academy-practice/);
  assert.match(ui, /academy-feedback/);
  assert.match(ui, /selectedAnswer: null/);
  assert.match(ui, /Try again/);
  assert.match(ui, /Review lesson/);
  assert.match(ui, /if \(correct\) next\.academy = completeLesson/);
  assert.match(ui, /disabled: !selected/);
  assert.match(store, /localStorage/);
  assert.match(definitions, /vantage\.academy\.phase1a\.mock/);
  assert.doesNotMatch(ui, /fetch\(/);
  assert.doesNotMatch(ui, /supabase/i);
  const retry = defaultAcademyState();
  retry.selectedAnswer = "give_card";
  retry.result = "incorrect";
  retry.attempts = 1;
  assert.equal(academyProgress(retry).completed, 8);
  const css = readFileSync(new URL("../css/concept-c.css", import.meta.url), "utf8");
  const tokens = readFileSync(new URL("../css/tokens.css", import.meta.url), "utf8");
  assert.match(css, /safe-area-inset-bottom/);
  assert.match(css, /188px/);
  assert.match(css, /min\(560px, 100%\)/);
  assert.match(tokens, /overflow-x: hidden/);
});
