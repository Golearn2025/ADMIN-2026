import {
  AIRPORT_LEVELS, AIRPORT_LOCATIONS, DAY_PERIODS, INTEGRITY_SCENARIOS, JOURNEY,
  LANGUAGE_OPTIONS, LANGUAGE_PROFICIENCY, QUESTIONS, SECTIONS, VEHICLE_CATEGORIES, WEEK_DAYS,
  questionsForSection,
} from "../js/definitions.mjs";
import { visibleQuestions } from "../js/conditions.mjs";
import { evaluateIntegrityReview } from "../js/integrity.mjs";
import { deriveFromHourly, parsePoundsToPence, penceToGbpInput } from "../js/rates.mjs";
import { applyDriverSubmission, loadState, saveState } from "../js/store.mjs";
import { integrityComplete, isAnswerComplete, missingRequired, normalisePostcodeDistrict } from "../js/validation.mjs";
import { prefillFromV1 } from "../js/prefill.mjs";
import {
  AIRPORT_GROUPS, PROFILE_SECTIONS, RATE_PRESENTATION, RATE_UNITS,
  estimatedMinutes, formatRequestedRate, greetingForHour, presentationFields, profileProgress, sectionQuestionProgress,
} from "../js/presentation.mjs";
import { renderAcademy } from "../js/academy-ui.mjs";
import { AcademyHeader, AcademyHeroImage, initialsFor } from "../js/academy-components.mjs";
import { mediaById } from "../js/academy-content.mjs";
import { normaliseAcademyState } from "../js/academy-assessment.mjs";

const app = document.getElementById("app");
const THEME_KEY = "vantage.academy.phase1a.theme";
const ui = { languageQuery: "", openAirport: "", openRateGroup: "", activeDay: "mon", savedNote: "" };

function theme() {
  const params = new URLSearchParams(location.search);
  const requested = params.get("theme");
  if (requested === "concept-a" || requested === "concept-b" || requested === "concept-c") return requested;
  const stored = localStorage.getItem(THEME_KEY);
  if (stored === "concept-a" || stored === "concept-b" || stored === "concept-c") return stored;
  return "concept-c";
}

function applyTheme() {
  document.body.dataset.theme = theme();
  const needsLegacyFonts = theme() !== "concept-c";
  let link = document.getElementById("legacy-fonts");
  if (needsLegacyFonts && !link) {
    link = document.createElement("link");
    link.id = "legacy-fonts";
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&family=Source+Sans+3:wght@400;500;600&display=swap";
    document.head.appendChild(link);
  }
}

function session() {
  const current = loadState().driverSession;
  current.academy = normaliseAcademyState(current.academy);
  return current;
}

function persist(nextSession) {
  const state = loadState();
  state.driverSession = nextSession;
  saveState(state);
}

function setAnswer(id, value) {
  const current = session();
  current.answers = { ...current.answers, [id]: value };
  persist(current);
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[char]));
}

function sectionMeta(sectionId) {
  const index = PROFILE_SECTIONS.findIndex((item) => item.id === sectionId);
  return { section: PROFILE_SECTIONS[index] ?? PROFILE_SECTIONS[0], index: index + 1, total: PROFILE_SECTIONS.length };
}

function reviewBar() {
  if (new URLSearchParams(location.search).get("bare") === "1") return "";
  return `<div class="review-bar" role="group" aria-label="Prototype review controls">
    <span>Prototype review</span>
    <button type="button" data-theme-choice="concept-c" aria-pressed="${theme() === "concept-c"}">C</button>
    <button type="button" data-theme-choice="concept-a" aria-pressed="${theme() === "concept-a"}">A</button>
    <button type="button" data-theme-choice="concept-b" aria-pressed="${theme() === "concept-b"}">B</button>
  </div>`;
}

function chrome(inner, dock = "", mode = "lesson") {
  if (theme() === "concept-c") {
    const current = session();
    const header = mode === "home"
      ? AcademyHeader({ mode: "home", initials: initialsFor(current.displayName) })
      : AcademyHeader({ mode: "lesson", backId: "chrome-back", exitId: "chrome-exit" });
    return `
      ${reviewBar()}
      <div class="shell academy-shell">
        ${header}
        ${inner}
      </div>
      ${dock}
      ${ui.savedNote ? `<div class="toast" role="status">${escapeHtml(ui.savedNote)}</div>` : ""}
    `;
  }
  return `
    <div class="shell">
      <header class="app-bar">
        <div class="brand-inline">
          <img class="brand-symbol" src="../assets/vantage-lane-symbol.png" alt="" />
          <span>Vantage Academy</span>
        </div>
        <div class="theme-switch" role="group" aria-label="Prototype theme">
          <button type="button" data-theme-choice="concept-c" aria-pressed="false" aria-label="Concept C, Vantage Lane Signature"><span class="theme-short">C</span><span class="theme-full">Concept C</span></button>
          <button type="button" data-theme-choice="concept-a" aria-pressed="${theme() === "concept-a"}" aria-label="Concept A, pearl white and champagne gold"><span class="theme-short">A</span><span class="theme-full">Concept A</span></button>
          <button type="button" data-theme-choice="concept-b" aria-pressed="${theme() === "concept-b"}" aria-label="Concept B, warm ivory and graphite"><span class="theme-short">B</span><span class="theme-full">Concept B</span></button>
        </div>
      </header>
      ${inner}
    </div>
    ${dock}
    ${ui.savedNote ? `<div class="toast" role="status">${escapeHtml(ui.savedNote)}</div>` : ""}
  `;
}

function bindChrome() {
  app.querySelectorAll("[data-theme-choice]").forEach((button) => {
    button.onclick = () => {
      localStorage.setItem(THEME_KEY, button.dataset.themeChoice);
      const url = new URL(location.href);
      url.searchParams.set("theme", button.dataset.themeChoice);
      history.replaceState({}, "", url);
      applyTheme();
      render();
    };
  });
  if (theme() !== "concept-c") return;
  document.getElementById("chrome-back")?.addEventListener("click", () => {
    const back = document.getElementById("back");
    if (back) {
      back.click();
      return;
    }
    const next = session();
    next.view = next.view === "journey" || next.view === "placeholder" ? "welcome" : "journey";
    persist(next);
    render();
  });
  document.getElementById("chrome-exit")?.addEventListener("click", () => {
    const next = session();
    next.view = "welcome";
    persist(next);
    flashSaved("Progress saved. You may leave and return.");
  });
}

function flashSaved(message = "Progress saved on this device") {
  ui.savedNote = message;
  render();
  window.setTimeout(() => {
    ui.savedNote = "";
    const toast = document.querySelector(".toast");
    if (toast) toast.remove();
  }, 1800);
}

function firstIncomplete(sectionId, answers) {
  const questions = visibleQuestions(questionsForSection(sectionId), answers);
  const index = questions.findIndex((question) => question.required && !isAnswerComplete(question, answers));
  return index < 0 ? 0 : index;
}

function renderWelcome(current) {
  const progress = profileProgress(current);
  const minutes = estimatedMinutes(current);
  const greeting = greetingForHour(new Date().getHours());
  const currentStep = JOURNEY.find((step) => step.interactive && journeyStatus(step, current) !== "Completed") ?? JOURNEY[8];
  const welcomeHero = theme() === "concept-c" ? AcademyHeroImage(mediaById("welcome")) : `<div class="logo-plate">
      <img class="brand-lockup welcome-logo" src="../assets/vantage-lane-logo-lockup.png" alt="Vantage Lane" />
    </div>`;
  app.innerHTML = chrome(`
    ${welcomeHero}
    <p class="eyebrow${theme() === "concept-c" ? "" : " center"}">Chauffeur Programme</p>
    <h1 class="${theme() === "concept-c" ? "page-title" : "center"}">Welcome to Vantage Lane</h1>
    <p class="lede${theme() === "concept-c" ? "" : " center"}">Your journey to becoming a Vantage Lane chauffeur starts here.</p>
    <div class="panel">
      <p class="eyebrow">${escapeHtml(greeting)}, ${escapeHtml(current.displayName)}</p>
      <div class="progress" aria-hidden="true"><span style="width:${progress.percent}%"></span></div>
      <div class="metrics">
        <div class="metric"><strong>${progress.percent}%</strong><span>Profile progress</span></div>
        <div class="metric"><strong>${minutes === 0 ? "Ready" : `${minutes} min`}</strong><span>Estimated time remaining</span></div>
        <div class="metric"><strong>Saved</strong><span>Answers stay on this device</span></div>
      </div>
      ${current.reusedFromV1 ? `<p class="note">Existing answers have been reused where the meaning is unchanged. Please complete the missing information.</p>` : ""}
      <p class="small">Completed: ${progress.done} of ${progress.total} required items. Current section: ${escapeHtml(currentStep.label)}. Progress is saved on this device.</p>
      <p class="small welcome-fictional">This prototype uses fictional information only.</p>
      <p class="small"><button type="button" class="text-link" id="academy-open-inline">Open My Academy demonstration</button></p>
    </div>
    <div class="actions-stack welcome-actions">
      <button class="primary" id="start">Continue onboarding</button>
      <button class="ghost" id="academy-open">Open My Academy</button>
      <button class="ghost" id="exit">Save and exit</button>
    </div>
    <div class="panel journey-preview">
      <p><strong>Completed</strong><span>${completedJourneyLabels(current)}</span></p>
      <p><strong>Required next</strong><span>${escapeHtml(currentStep.label)}</span></p>
      <p><strong>Upcoming</strong><span>Commercial review, then Vantage Academy training</span></p>
    </div>
  `, `<div class="dock welcome-dock"><div class="dock-inner">
      <button class="ghost" id="exit-dock">Save and exit</button>
      <button class="primary" id="start-dock">Continue onboarding</button>
    </div></div>`, "home");
  bindChrome();
  const openAcademy = () => {
    const next = session();
    next.view = "academy-home";
    persist(next);
    render();
  };
  document.getElementById("academy-open")?.addEventListener("click", openAcademy);
  document.getElementById("academy-open-inline")?.addEventListener("click", openAcademy);
  const start = () => {
    const next = session();
    if (next.reusedFromV1 && Object.keys(next.answers).length === 0) next.answers = prefillFromV1(next.v1Answers);
    next.view = "journey";
    persist(next);
    render();
  };
  const leave = () => flashSaved("Progress saved. You may leave and return.");
  document.getElementById("start").onclick = start;
  document.getElementById("exit").onclick = leave;
  document.getElementById("start-dock").onclick = start;
  document.getElementById("exit-dock").onclick = leave;
}

function completedJourneyLabels(current) {
  const done = JOURNEY.filter((step) => step.interactive && journeyStatus(step, current) === "Completed").map((step) => step.label);
  return done.length ? done.join(", ") : "No professional profile sections completed yet";
}

function journeyStatus(step, current) {
  if (!step.interactive) return "Upcoming stage";
  if (step.id === "integrity") return integrityComplete(INTEGRITY_SCENARIOS, current.integrity) ? "Completed" : "Available now";
  const sectionId = step.id === "commercial" ? "commercial" : step.id;
  const questions = visibleQuestions(questionsForSection(sectionId), current.answers);
  if (!questions.length) return "Available now";
  const missing = missingRequired(questions, current.answers);
  if (missing.length === 0) return "Completed";
  if (questions.some((question) => isAnswerComplete(question, current.answers) && current.answers[question.id] != null)) return "In progress";
  return "Available now";
}

function renderJourney(current) {
  const progress = profileProgress(current);
  const groups = [
    { title: "Earlier onboarding stages", steps: JOURNEY.filter((step) => step.step <= 4) },
    { title: "Professional profile", steps: JOURNEY.filter((step) => step.step >= 5 && step.step <= 9) },
    { title: "Upcoming stages", steps: JOURNEY.filter((step) => step.step >= 10) },
  ];
  const currentStep = JOURNEY.find((step) => step.interactive && journeyStatus(step, current) !== "Completed") ?? JOURNEY[4];
  app.innerHTML = chrome(`
    <p class="eyebrow">Onboarding progress</p>
    <h1>Your journey</h1>
    <p class="lede">What is complete, what is required next, and how long the remaining profile may take.</p>
    <div class="panel">
      <div class="progress"><span style="width:${progress.percent}%"></span></div>
      <p>${progress.percent}% complete · about ${estimatedMinutes(current) || "a few"} minutes remaining</p>
      <p class="note">Current section: ${escapeHtml(currentStep.label)}. Progress is saved automatically.</p>
    </div>
    ${groups.map((group) => `
      <p class="group-title">${group.title}</p>
      <div class="journey">
        ${group.steps.map((step) => {
          const status = journeyStatus(step, current);
          return `<button class="stage ${status === "Completed" ? "done" : ""} ${step.id === currentStep.id ? "current" : ""}" data-step="${step.step}">
            <span class="num">${String(step.step).padStart(2, "0")}</span>
            <span>${escapeHtml(step.label)}<br /><small>${step.interactive ? status : "Recorded earlier in onboarding"}</small></span>
            <small>${status === "Completed" ? "Done" : ""}</small>
          </button>`;
        }).join("")}
      </div>
    `).join("")}
    <div class="actions-stack journey-actions">
      <button class="primary" id="resume">Continue onboarding</button>
      <button class="ghost" id="review">Review answers</button>
      <button class="ghost" id="exit">Save and exit</button>
    </div>
  `, `<div class="dock journey-dock"><div class="dock-inner">
      <button class="ghost" id="exit-dock">Save and exit</button>
      <button class="primary" id="resume-dock">Continue onboarding</button>
    </div></div>`);
  bindChrome();
  app.querySelectorAll("[data-step]").forEach((button) => {
    button.onclick = () => openStep(Number(button.dataset.step));
  });
  const resume = () => openStep(currentStep.step);
  const leaveJourney = () => { const next = session(); next.view = "welcome"; persist(next); flashSaved(); };
  document.getElementById("resume").onclick = resume;
  document.getElementById("review").onclick = () => { const next = session(); next.view = "review"; persist(next); render(); };
  document.getElementById("exit").onclick = leaveJourney;
  document.getElementById("resume-dock").onclick = resume;
  document.getElementById("exit-dock").onclick = leaveJourney;
}

function openStep(stepNumber) {
  const step = JOURNEY.find((item) => item.step === stepNumber);
  const next = session();
  if (!step.interactive) {
    next.view = "placeholder";
    next.placeholder = step;
  } else if (step.id === "integrity") {
    next.view = "integrity";
    next.integrityIndex = next.integrityIndex ?? 0;
  } else {
    next.view = "section";
    next.sectionId = step.id;
    next.questionIndex = firstIncomplete(step.id, next.answers);
  }
  persist(next);
  render();
}

function renderPlaceholder(current) {
  const step = current.placeholder;
  app.innerHTML = chrome(`
    <p class="eyebrow">Wider onboarding</p>
    <h1>${escapeHtml(step.label)}</h1>
    <div class="panel"><p>This stage belongs to the full chauffeur journey. It is shown for context and is not completed in this prototype.</p></div>
    <button class="primary" id="back">Return to journey</button>
  `);
  bindChrome();
  document.getElementById("back").onclick = () => { const next = session(); next.view = "journey"; persist(next); render(); };
}

function choiceButtons(question, selected, multiple) {
  const values = multiple ? selected ?? [] : [selected];
  return question.options.map((option) => `
    <button type="button" class="choice" data-choice="${option.id}" aria-pressed="${values.includes(option.id)}">${escapeHtml(option.label)}</button>
  `).join("");
}

function renderQuestion(question, answers) {
  const value = answers[question.id];
  let body = "";
  if (question.supportingText) body += `<p class="note">${escapeHtml(question.supportingText)}</p>`;
  if (question.hint) body += `<p class="muted">${escapeHtml(question.hint)}</p>`;
  if (question.type === "single") body += choiceButtons(question, value, false);
  if (question.type === "multiple" || question.type === "max_three") {
    body += `<div class="chips">${question.options.map((option) => {
      const selected = (value ?? []).includes(option.id);
      return `<button type="button" class="chip" data-choice="${option.id}" aria-pressed="${selected}">${escapeHtml(option.label)}</button>`;
    }).join("")}</div>`;
    if ((value ?? []).includes("other")) body += `<label class="field"><span>Please specify</span><input data-other="${question.id}" value="${escapeHtml(answers[`${question.id}_other`] ?? "")}" /></label>`;
  }
  if (question.type === "ranking") {
    body += question.options.map((option) => {
      const rank = (value ?? []).indexOf(option.id);
      return `<button type="button" class="choice" data-choice="${option.id}" aria-pressed="${rank >= 0}">${rank >= 0 ? `${rank + 1}. ` : ""}${escapeHtml(option.label)}</button>`;
    }).join("");
    body += `<p class="small">Select exactly three priorities, in order of importance.</p>`;
  }
  if (question.type === "text") {
    body += `<label class="field"><span>Your answer</span><textarea data-text="${question.id}">${escapeHtml(value ?? "")}</textarea></label>`;
  }
  if (question.type === "languages") body += renderLanguages(value);
  if (question.type === "ratings") {
    body += question.categories.map((category) => `
      <div class="panel"><strong>${escapeHtml(category.label)}</strong>
        <div class="chips">${[1, 2, 3, 4, 5].map((score) => `<button type="button" class="chip" data-rate="${category.id}" data-score="${score}" aria-pressed="${value?.[category.id] === score}">${score}</button>`).join("")}</div>
      </div>`).join("");
  }
  if (question.type === "airports") body += renderAirports(value, answers);
  if (question.type === "location") {
    body += `<label class="field"><span>Town or city</span><input data-town value="${escapeHtml(value?.town ?? "")}" autocomplete="address-level2" /></label>
      <label class="field"><span>Postcode district</span><input data-district value="${escapeHtml(value?.district ?? "")}" placeholder="HA8" autocapitalize="characters" /></label>`;
  }
  if (question.type === "availability") body += renderAvailability(value);
  if (question.type === "qualifications") body += renderQualifications(value);
  if (question.type === "rates") body += renderRates(value ?? {});
  return body;
}

function renderLanguages(value) {
  const selected = value ?? [];
  const query = ui.languageQuery.trim().toLowerCase();
  const available = LANGUAGE_OPTIONS.filter((language) => language.label.toLowerCase().includes(query));
  return `
    <label class="field"><span>Search languages</span><input id="lang-search" value="${escapeHtml(ui.languageQuery)}" placeholder="English, French…" /></label>
    <div class="chips">${available.map((language) => `<button type="button" class="chip" data-add-lang="${language.id}" aria-pressed="${selected.some((item) => item.id === language.id)}">${escapeHtml(language.label)}</button>`).join("")}</div>
    ${selected.map((item) => {
      const language = LANGUAGE_OPTIONS.find((entry) => entry.id === item.id);
      return `<label class="field"><span>${escapeHtml(language?.label ?? item.id)} proficiency</span>
        <select data-lang="${item.id}">
          <option value="">Select level</option>
          ${LANGUAGE_PROFICIENCY.map((level) => `<option value="${level.id}" ${item.proficiency === level.id ? "selected" : ""}>${level.label}</option>`).join("")}
        </select></label>`;
    }).join("") || `<p class="muted">Select each language you can use with passengers.</p>`}
  `;
}

function renderAirports(value, answers) {
  return AIRPORT_GROUPS.map((group) => {
    const locations = group.locationIds.map((id) => AIRPORT_LOCATIONS.find((item) => item.id === id)).filter(Boolean);
    const done = locations.filter((location) => value?.[location.id]).length;
    return `<details class="block" ${ui.openAirport === group.id ? "open" : ""} data-airport-group="${group.id}">
      <summary><span>${escapeHtml(group.label)}</span><small>${done} of ${locations.length} completed</small></summary>
      <div class="block-body">
      ${locations.map((location) => `
        <div class="panel">
          <strong>${escapeHtml(location.label)}</strong>
          <div class="chips">${AIRPORT_LEVELS.map((level) => `<button type="button" class="chip" data-airport="${location.id}" data-level="${level.id}" aria-pressed="${value?.[location.id] === level.id}">${level.label}</button>`).join("")}</div>
          ${location.id === "other_fbo" ? `<label class="field"><span>Other airport or FBO</span><input data-other="q24" value="${escapeHtml(answers.q24_other ?? "")}" /></label>` : ""}
        </div>`).join("")}
      </div>
    </details>`;
  }).join("");
}

function renderAvailability(value) {
  const day = WEEK_DAYS.find((item) => item.id === ui.activeDay) ?? WEEK_DAYS[0];
  const periods = value?.days?.[day.id] ?? [];
  const summary = value?.flexible
    ? "Flexible — any day and period"
    : WEEK_DAYS.filter((item) => (value?.days?.[item.id] ?? []).length).map((item) => item.label).join(", ") || "No usual days selected yet";
  return `
    <p class="note">Usual availability: ${escapeHtml(summary)}</p>
    <div class="chips">
      <button type="button" class="chip" data-avail="weekdays">Weekdays</button>
      <button type="button" class="chip" data-avail="weekends">Weekends</button>
      <button type="button" class="chip" data-avail="flexible" aria-pressed="${Boolean(value?.flexible)}">Flexible</button>
      <button type="button" class="chip" data-avail="apply">Apply to weekdays</button>
    </div>
    <div class="day-strip">${WEEK_DAYS.map((item) => `<button type="button" class="chip" data-pick-day="${item.id}" aria-pressed="${ui.activeDay === item.id}">${item.label.slice(0, 3)}</button>`).join("")}</div>
    <div class="panel availability-day">
      <strong>${escapeHtml(day.label)}</strong>
      <div class="period-grid">${DAY_PERIODS.map((period) => `<button type="button" class="chip" data-day="${day.id}" data-period="${period.id}" aria-pressed="${periods.includes(period.id)}">${period.label}</button>`).join("")}</div>
    </div>
  `;
}

function renderQualifications(value) {
  const selected = value?.selected ?? [];
  const question = QUESTIONS.find((item) => item.id === "q06");
  return `${question.options.map((option) => `<button type="button" class="choice" data-qual="${option.id}" aria-pressed="${selected.includes(option.id)}">${escapeHtml(option.label)}</button>`).join("")}
    ${selected.includes("other") ? `<label class="field"><span>Please specify</span><input data-qual-other value="${escapeHtml(value?.otherText ?? "")}" /></label>` : ""}
    ${selected.filter((id) => id !== "none").map((id) => {
      const evidence = value?.evidence?.[id] ?? {};
      return `<details class="block"><summary>Optional details · ${escapeHtml(question.options.find((item) => item.id === id)?.label ?? id)}</summary>
        <label class="field"><span>Qualification name</span><input data-evi="${id}" data-field="name" value="${escapeHtml(evidence.name ?? "")}" /></label>
        <label class="field"><span>Issuing organisation</span><input data-evi="${id}" data-field="issuer" value="${escapeHtml(evidence.issuer ?? "")}" /></label>
        <label class="field"><span>Date issued</span><input data-evi="${id}" data-field="issued" type="date" value="${escapeHtml(evidence.issued ?? "")}" /></label>
        <label class="field"><span>Expiry date</span><input data-evi="${id}" data-field="expiry" type="date" value="${escapeHtml(evidence.expiry ?? "")}" /></label>
        <p class="small">Declared only. Evidence upload is not available in this prototype, and nothing here is treated as verified.</p>
      </details>`;
    }).join("")}`;
}

function renderRates(value) {
  const preference = value.ratePreference ?? "";
  const selected = value.vehicleCategoryIds ?? [];
  const active = selected[0];
  return `
    <button type="button" class="choice" data-pref="operator" aria-pressed="${preference === "operator" || preference === "industry"}">I normally work with operator-provided rates</button>
    <button type="button" class="choice" data-pref="own" aria-pressed="${preference === "own"}">I prefer to state my own requested rates</button>
    <label class="field"><span>VAT registered</span>
      <select data-vat>
        <option value="">Select</option>
        <option value="yes" ${value.vatRegistered === true ? "selected" : ""}>Yes</option>
        <option value="no" ${value.vatRegistered === false ? "selected" : ""}>No</option>
      </select>
    </label>
    ${preference === "own" ? `
      <p class="muted">Select only the vehicle categories you drive.</p>
      <div class="chips vehicle-chips">${VEHICLE_CATEGORIES.map((category) => `<button type="button" class="chip" data-cat="${category.id}" aria-pressed="${selected.includes(category.id)}">${category.name}</button>`).join("")}</div>
      ${selected.map((categoryId) => {
        const category = VEHICLE_CATEGORIES.find((item) => item.id === categoryId);
        return `<details class="block" ${categoryId === active ? "open" : ""}>
          <summary><span>${escapeHtml(category?.name ?? categoryId)}</span><small>Selected vehicle category</small></summary>
          ${RATE_PRESENTATION.map((block) => {
            const fields = presentationFields(block).filter((field) => field.unit !== "text");
            const entered = fields.filter((field) => typeof value.ratesByCategory?.[categoryId]?.[field.id] === "number").length;
            return `<details class="block" ${ui.openRateGroup === `${categoryId}:${block.id}` ? "open" : ""} data-rate-group="${categoryId}:${block.id}">
              <summary><span>${escapeHtml(block.label)}</span><small>${entered ? `${entered} of ${fields.length} entered` : "Not started"}</small></summary>
              <div class="block-body">
              ${presentationFields(block).map((field) => {
                const amount = value.ratesByCategory?.[categoryId]?.[field.id];
                return field.unit === "text"
                  ? `<label class="field"><span>${escapeHtml(field.label)}</span><input data-rate-text="${categoryId}:${field.id}" value="${escapeHtml(value.rateNotes?.[categoryId]?.[field.id] ?? "")}" /></label>`
                  : `<label class="rate-row"><span>${escapeHtml(field.label)}</span><span class="money"><span>£</span><input data-rate-field="${categoryId}:${field.id}" value="${penceToGbpInput(amount)}" inputmode="decimal" placeholder="Enter amount" /><em>${field.id === "half_day_5_hours" ? "/ 5 hours" : field.id === "full_day_10_hours" ? "/ 10 hours" : (RATE_UNITS[field.unit] ?? "")}</em></span>${typeof amount === "number" ? `<small>${escapeHtml(formatRequestedRate(field.id, amount))}</small>` : ""}</label>`;
              }).join("")}
              </div>
            </details>`;
          }).join("")}
        </details>`;
      }).join("")}
    ` : ""}
  `;
}

function bindQuestion(question) {
  const root = app;
  root.querySelectorAll("[data-choice]").forEach((button) => {
    button.onclick = () => {
      const answers = session().answers;
      if (question.type === "single") setAnswer(question.id, button.dataset.choice);
      else {
        const selected = new Set(answers[question.id] ?? []);
        const option = question.options.find((item) => item.id === button.dataset.choice);
        if (option?.exclusive) setAnswer(question.id, selected.has(option.id) ? [] : [option.id]);
        else {
          selected.delete("none");
          if (selected.has(option.id)) selected.delete(option.id);
          else if (!question.maxSelections || selected.size < question.maxSelections) selected.add(option.id);
          setAnswer(question.id, [...selected]);
        }
      }
      render();
    };
  });
  root.querySelector("[data-text]")?.addEventListener("change", (event) => setAnswer(question.id, event.target.value));
  root.querySelector("[data-other]")?.addEventListener("change", (event) => setAnswer(`${question.id}_other`, event.target.value));
  document.getElementById("lang-search")?.addEventListener("input", (event) => {
    ui.languageQuery = event.target.value;
    render();
    document.getElementById("lang-search")?.focus();
  });
  root.querySelectorAll("[data-add-lang]").forEach((button) => {
    button.onclick = () => {
      const selected = [...(session().answers.q05 ?? [])];
      const index = selected.findIndex((item) => item.id === button.dataset.addLang);
      if (index >= 0) selected.splice(index, 1);
      else selected.push({ id: button.dataset.addLang, proficiency: "" });
      setAnswer("q05", selected);
      render();
    };
  });
  root.querySelectorAll("[data-lang]").forEach((select) => {
    select.onchange = () => {
      const next = (session().answers.q05 ?? []).map((item) => item.id === select.dataset.lang ? { ...item, proficiency: select.value } : item);
      setAnswer("q05", next);
    };
  });
  root.querySelectorAll("[data-rate]").forEach((button) => {
    button.onclick = () => {
      const ratings = { ...(session().answers.q08 ?? {}) };
      ratings[button.dataset.rate] = Number(button.dataset.score);
      setAnswer("q08", ratings);
      render();
    };
  });
  root.querySelectorAll("[data-airport-group]").forEach((block) => {
    block.addEventListener("toggle", () => {
      ui.openAirport = block.open ? block.dataset.airportGroup : (ui.openAirport === block.dataset.airportGroup ? "" : ui.openAirport);
    });
  });
  root.querySelectorAll("[data-airport]").forEach((button) => {
    button.onclick = () => {
      const airports = { ...(session().answers.q24 ?? {}) };
      airports[button.dataset.airport] = button.dataset.level;
      setAnswer("q24", airports);
      render();
    };
  });
  const saveLocation = () => setAnswer("q11", {
    town: root.querySelector("[data-town]")?.value ?? "",
    district: normalisePostcodeDistrict(root.querySelector("[data-district]")?.value ?? ""),
  });
  root.querySelector("[data-town]")?.addEventListener("change", saveLocation);
  root.querySelector("[data-district]")?.addEventListener("change", saveLocation);
  bindAvailability(root);
  bindQualifications(root);
  bindRates(root);
}

function bindAvailability(root) {
  if (!root.querySelector("[data-pick-day]")) return;
  const read = () => session().answers.q27 ?? { flexible: false, days: {} };
  root.querySelectorAll("[data-pick-day]").forEach((button) => {
    button.onclick = () => { ui.activeDay = button.dataset.pickDay; render(); };
  });
  root.querySelectorAll("[data-day]").forEach((button) => {
    button.onclick = () => {
      const value = read();
      const days = { ...(value.days ?? {}) };
      const periods = new Set(days[button.dataset.day] ?? []);
      if (periods.has(button.dataset.period)) periods.delete(button.dataset.period);
      else periods.add(button.dataset.period);
      days[button.dataset.day] = [...periods];
      setAnswer("q27", { flexible: false, days });
      render();
    };
  });
  root.querySelector("[data-avail='flexible']")?.addEventListener("click", () => {
    setAnswer("q27", { flexible: true, days: {} });
    render();
  });
  root.querySelector("[data-avail='weekdays']")?.addEventListener("click", () => {
    const days = { ...(read().days ?? {}) };
    ["mon", "tue", "wed", "thu", "fri"].forEach((day) => { days[day] = days[day]?.length ? days[day] : ["daytime"]; });
    setAnswer("q27", { flexible: false, days });
    render();
  });
  root.querySelector("[data-avail='weekends']")?.addEventListener("click", () => {
    const days = { ...(read().days ?? {}) };
    days.sat = days.sat?.length ? days.sat : ["daytime"];
    days.sun = days.sun?.length ? days.sun : ["daytime"];
    setAnswer("q27", { flexible: false, days });
    render();
  });
  root.querySelector("[data-avail='apply']")?.addEventListener("click", () => {
    const value = read();
    const source = value.days?.[ui.activeDay] ?? ["daytime"];
    const days = { ...(value.days ?? {}) };
    ["mon", "tue", "wed", "thu", "fri"].forEach((day) => { days[day] = [...source]; });
    setAnswer("q27", { flexible: false, days });
    render();
  });
}

function bindQualifications(root) {
  if (!root.querySelector("[data-qual]")) return;
  root.querySelectorAll("[data-qual]").forEach((button) => {
    button.onclick = () => {
      const current = session().answers.q06 ?? { selected: [], evidence: {} };
      let selected = new Set(current.selected ?? []);
      if (button.dataset.qual === "none") selected = new Set(selected.has("none") ? [] : ["none"]);
      else {
        selected.delete("none");
        if (selected.has(button.dataset.qual)) selected.delete(button.dataset.qual);
        else selected.add(button.dataset.qual);
      }
      setAnswer("q06", { ...current, selected: [...selected] });
      render();
    };
  });
  root.querySelector("[data-qual-other]")?.addEventListener("change", (event) => {
    const current = session().answers.q06 ?? { selected: [], evidence: {} };
    setAnswer("q06", { ...current, otherText: event.target.value });
  });
  root.querySelectorAll("[data-evi]").forEach((input) => {
    input.onchange = () => {
      const current = session().answers.q06 ?? { selected: [], evidence: {} };
      const evidence = { ...(current.evidence ?? {}) };
      evidence[input.dataset.evi] = { ...(evidence[input.dataset.evi] ?? {}), [input.dataset.field]: input.value };
      setAnswer("q06", { ...current, evidence });
    };
  });
}

function bindRates(root) {
  if (!root.querySelector("[data-pref]")) return;
  const current = () => session().answers.q17 ?? {};
  root.querySelectorAll("[data-pref]").forEach((button) => {
    button.onclick = () => { setAnswer("q17", { ...current(), ratePreference: button.dataset.pref }); render(); };
  });
  root.querySelector("[data-vat]")?.addEventListener("change", (event) => {
    setAnswer("q17", { ...current(), vatRegistered: event.target.value === "" ? null : event.target.value === "yes" });
  });
  root.querySelectorAll("[data-cat]").forEach((button) => {
    button.onclick = () => {
      const selected = new Set(current().vehicleCategoryIds ?? []);
      if (selected.has(button.dataset.cat)) selected.delete(button.dataset.cat);
      else selected.add(button.dataset.cat);
      setAnswer("q17", { ...current(), vehicleCategoryIds: [...selected] });
      render();
    };
  });
  root.querySelectorAll("[data-rate-group]").forEach((block) => {
    block.addEventListener("toggle", () => {
      ui.openRateGroup = block.open ? block.dataset.rateGroup : (ui.openRateGroup === block.dataset.rateGroup ? "" : ui.openRateGroup);
    });
  });
  root.querySelectorAll("[data-rate-field]").forEach((input) => {
    input.onchange = () => {
      const [categoryId, fieldId] = input.dataset.rateField.split(":");
      const rates = { ...(current().ratesByCategory ?? {}) };
      let categoryRates = { ...(rates[categoryId] ?? {}) };
      categoryRates[fieldId] = parsePoundsToPence(input.value);
      if (fieldId === "hourly_rate") categoryRates = deriveFromHourly(categoryRates, categoryRates.hourly_rate);
      rates[categoryId] = categoryRates;
      setAnswer("q17", { ...current(), ratesByCategory: rates });
      render();
    };
  });
  root.querySelectorAll("[data-rate-text]").forEach((input) => {
    input.onchange = () => {
      const [categoryId, fieldId] = input.dataset.rateText.split(":");
      const notes = { ...(current().rateNotes ?? {}) };
      notes[categoryId] = { ...(notes[categoryId] ?? {}), [fieldId]: input.value };
      setAnswer("q17", { ...current(), rateNotes: notes });
    };
  });
}

function dock(backLabel = "Previous", nextLabel = "Continue") {
  return `<div class="dock"><div class="dock-inner">
    <button class="ghost" id="back">${backLabel}</button>
    <button class="primary" id="next">${nextLabel}</button>
  </div></div>`;
}

function renderSection(current) {
  const meta = sectionMeta(current.sectionId);
  const questions = visibleQuestions(questionsForSection(meta.section.id), current.answers);
  const index = Math.min(Math.max(current.questionIndex ?? 0, 0), Math.max(questions.length - 1, 0));
  const question = questions[index];
  const progress = sectionQuestionProgress(meta.section.id, current.answers, question?.id);
  const incomplete = question && question.required && !isAnswerComplete(question, current.answers);
  app.innerHTML = chrome(`
    <p class="eyebrow">${escapeHtml(meta.section.label)}</p>
    <p class="small">Section ${meta.index} of ${meta.total} · Question ${progress.index} of ${progress.total}</p>
    <div class="progress"><span style="width:${Math.round((progress.index / progress.total) * 100)}%"></span></div>
    <div class="chips section-jump">${PROFILE_SECTIONS.map((item) => `<button type="button" class="chip" data-section="${item.id}" aria-pressed="${item.id === meta.section.id}">${item.number}</button>`).join("")}</div>
    <h1>${escapeHtml(question?.prompt ?? "Section complete")}</h1>
    ${question ? renderQuestion(question, current.answers) : ""}
    ${incomplete && current.showQuestionHint ? `<p class="error">Please answer this question, or continue and return later.</p>` : ``}
  `, dock("Previous", index === questions.length - 1 ? "Save and continue" : "Continue"));
  bindChrome();
  if (question) bindQuestion(question);
  app.querySelectorAll("[data-section]").forEach((button) => {
    button.onclick = () => {
      const next = session();
      next.sectionId = button.dataset.section;
      next.questionIndex = 0;
      persist(next);
      render();
    };
  });
  document.getElementById("back").onclick = () => {
    const next = session();
    if (index > 0) next.questionIndex = index - 1;
    else {
      const sectionIndex = PROFILE_SECTIONS.findIndex((item) => item.id === meta.section.id);
      if (sectionIndex <= 0) next.view = "journey";
      else {
        const previous = PROFILE_SECTIONS[sectionIndex - 1];
        next.sectionId = previous.id;
        next.questionIndex = visibleQuestions(questionsForSection(previous.id), next.answers).length - 1;
      }
    }
    persist(next);
    render();
  };
  document.getElementById("next").onclick = () => {
    flushVisibleFields(question);
    const live = session();
    const stillOpen = question && question.required && !isAnswerComplete(question, live.answers);
    if (stillOpen && !live.showQuestionHint) {
      live.showQuestionHint = true;
      persist(live);
      render();
      return;
    }
    live.showQuestionHint = false;
    if (index < questions.length - 1) live.questionIndex = index + 1;
    else {
      const sectionIndex = PROFILE_SECTIONS.findIndex((item) => item.id === meta.section.id);
      if (sectionIndex === PROFILE_SECTIONS.length - 1) {
        live.view = "integrity";
        live.integrityIndex = 0;
      } else {
        live.sectionId = PROFILE_SECTIONS[sectionIndex + 1].id;
        live.questionIndex = 0;
      }
    }
    persist(live);
    flashSaved();
  };
}

function renderIntegrity(current) {
  const index = Math.min(current.integrityIndex ?? 0, INTEGRITY_SCENARIOS.length - 1);
  const scenario = INTEGRITY_SCENARIOS[index];
  const answer = current.integrity[scenario.id] ?? {};
  app.innerHTML = chrome(`
    <p class="eyebrow">Professional integrity</p>
    <p class="small">Initial assessment · Situation ${index + 1} of ${INTEGRITY_SCENARIOS.length}</p>
    <div class="progress"><span style="width:${Math.round(((index + 1) / INTEGRITY_SCENARIOS.length) * 100)}%"></span></div>
    <h1>${escapeHtml(scenario.title)}</h1>
    <p class="lede">Please consider this professional situation and choose the response that reflects how you would act.</p>
    <article class="panel">
      <p>${escapeHtml(scenario.prompt)}</p>
    </article>
    ${scenario.options.map((option) => `<button type="button" class="option" data-s="${scenario.id}" data-choice="${option.id}" aria-pressed="${answer.choice === option.id}">${escapeHtml(option.label)}</button>`).join("")}
    ${scenario.type === "single_with_text" ? `<label class="field"><span>Optional explanation</span><textarea data-explain="${scenario.id}">${escapeHtml(answer.explanation ?? "")}</textarea></label>` : ""}
    <p class="small integrity-note">This is not the Academy examination. There is no score shown here.</p>
  `, dock("Previous", index === INTEGRITY_SCENARIOS.length - 1 ? "Review answers" : "Continue"));
  bindChrome();
  app.querySelectorAll("[data-s]").forEach((button) => {
    button.onclick = () => {
      const next = session();
      next.integrity = { ...next.integrity, [button.dataset.s]: { ...(next.integrity[button.dataset.s] ?? {}), choice: button.dataset.choice } };
      persist(next);
      render();
    };
  });
  app.querySelector("[data-explain]")?.addEventListener("change", (event) => {
    const next = session();
    next.integrity = { ...next.integrity, [scenario.id]: { ...(next.integrity[scenario.id] ?? {}), explanation: event.target.value } };
    persist(next);
  });
  document.getElementById("back").onclick = () => {
    const next = session();
    if (index > 0) next.integrityIndex = index - 1;
    else { next.view = "section"; next.sectionId = "development"; next.questionIndex = 0; }
    persist(next);
    render();
  };
  document.getElementById("next").onclick = () => {
    const next = session();
    if (index < INTEGRITY_SCENARIOS.length - 1) next.integrityIndex = index + 1;
    else next.view = "review";
    persist(next);
    flashSaved();
  };
}

function renderReview(current) {
  const missing = missingRequired(QUESTIONS, current.answers);
  const integrityOk = integrityComplete(INTEGRITY_SCENARIOS, current.integrity);
  app.innerHTML = chrome(`
    <p class="eyebrow">Review</p>
    <h1>Check your answers</h1>
    <p class="lede">You may return to any section. Earlier answers remain saved.</p>
    ${PROFILE_SECTIONS.map((section) => `<button class="choice" data-edit="${section.id}">Edit ${escapeHtml(section.label)}</button>`).join("")}
    <button class="choice" data-edit="integrity">Edit Professional Integrity</button>
    ${missing.length || !integrityOk ? `<p class="error">Some required answers are still missing. Submission becomes available once the profile is complete.</p>` : `<p class="ok">All required answers are present.</p>`}
  `, dock("Back", "Submit profile"));
  bindChrome();
  app.querySelectorAll("[data-edit]").forEach((button) => {
    button.onclick = () => {
      const next = session();
      if (button.dataset.edit === "integrity") { next.view = "integrity"; next.integrityIndex = 0; }
      else { next.view = "section"; next.sectionId = button.dataset.edit; next.questionIndex = 0; }
      persist(next);
      render();
    };
  });
  document.getElementById("back").onclick = () => { const next = session(); next.view = "integrity"; persist(next); render(); };
  const submit = document.getElementById("next");
  submit.disabled = Boolean(missing.length || !integrityOk);
  submit.onclick = () => {
    const next = session();
    next.integrityReview = evaluateIntegrityReview(next.integrity);
    applyDriverSubmission(next);
    render();
  };
}

function renderComplete(current) {
  const progress = profileProgress(current);
  const completeBrand = theme() === "concept-c"
    ? AcademyHeroImage(mediaById("academy"))
    : `<div class="logo-plate">
      <img class="brand-lockup welcome-logo" src="../assets/vantage-lane-logo-lockup.png" alt="Vantage Lane" />
    </div>`;
  app.innerHTML = chrome(`
    ${completeBrand}
    <p class="eyebrow${theme() === "concept-c" ? "" : " center"}">Submission received</p>
    <h1 class="${theme() === "concept-c" ? "page-title" : "center"}">Thank you, ${escapeHtml(current.displayName)}</h1>
    <p class="lede${theme() === "concept-c" ? "" : " center"}">Your professional profile has been submitted for review.</p>
    <div class="panel">
      <p><strong>Profile summary</strong></p>
      <p>Your professional answers have been recorded for review.</p>
      <p>Vehicle on file: ${escapeHtml(current.vehicle)}</p>
      <p class="note">This confirmation does not mean you are accredited, approved, or eligible for assignments.</p>
    </div>
    <div class="panel">
      <p><strong>What happens next</strong></p>
      <p>A commercial review of your requested rates will follow separately. Those figures remain informational.</p>
      <p>Vantage Academy training is a later stage. It has not started.</p>
    </div>
    <div class="actions-stack complete-actions">
      <a class="primary" href="../" style="display:grid;place-items:center;text-decoration:none">Return to the prototype hub</a>
      <p class="small">You may close this page. Your submission remains saved on this device for review.</p>
    </div>
  `, `<div class="dock complete-dock"><div class="dock-inner complete-dock-inner">
      <a class="primary" href="../" style="display:grid;place-items:center;text-decoration:none">Return to the prototype hub</a>
    </div></div>`, "home");
  bindChrome();
}

function flushVisibleFields(question) {
  if (!question) return;
  const text = app.querySelector("[data-text]");
  if (text) setAnswer(question.id, text.value);
  const other = app.querySelector("[data-other]");
  if (other) setAnswer(`${question.id}_other`, other.value);
  if (question.type === "location") {
    setAnswer("q11", {
      town: app.querySelector("[data-town]")?.value ?? "",
      district: normalisePostcodeDistrict(app.querySelector("[data-district]")?.value ?? ""),
    });
  }
  if (question.type === "rates") {
    const current = session().answers.q17 ?? {};
    const rates = { ...(current.ratesByCategory ?? {}) };
    app.querySelectorAll("[data-rate-field]").forEach((input) => {
      const [categoryId, fieldId] = input.dataset.rateField.split(":");
      let categoryRates = { ...(rates[categoryId] ?? {}) };
      categoryRates[fieldId] = parsePoundsToPence(input.value);
      if (fieldId === "hourly_rate") categoryRates = deriveFromHourly(categoryRates, categoryRates.hourly_rate);
      rates[categoryId] = categoryRates;
    });
    const notes = { ...(current.rateNotes ?? {}) };
    app.querySelectorAll("[data-rate-text]").forEach((input) => {
      const [categoryId, fieldId] = input.dataset.rateText.split(":");
      notes[categoryId] = { ...(notes[categoryId] ?? {}), [fieldId]: input.value };
    });
    setAnswer("q17", { ...current, ratesByCategory: rates, rateNotes: notes });
  }
}

function render() {
  applyTheme();
  const current = session();
  if (String(current.view || "").startsWith("academy-")) {
    return renderAcademy(app, {
      theme: theme(),
      onTheme: (choice) => {
        localStorage.setItem(THEME_KEY, choice);
        const url = new URL(location.href);
        url.searchParams.set("theme", choice);
        history.replaceState({}, "", url);
        applyTheme();
        render();
      },
      onExitToWelcome: (message) => {
        const next = session();
        next.view = "welcome";
        persist(next);
        flashSaved(message);
      },
    });
  }
  if (current.submitted || current.view === "complete") return renderComplete(current);
  if (current.view === "welcome") return renderWelcome(current);
  if (current.view === "journey") return renderJourney(current);
  if (current.view === "placeholder") return renderPlaceholder(current);
  if (current.view === "integrity") return renderIntegrity(current);
  if (current.view === "review") return renderReview(current);
  return renderSection(current);
}

function applyReviewQuery() {
  const params = new URLSearchParams(location.search);
  const review = params.get("review");
  if (!review) return;
  if (params.get("fresh") === "1") {
    const seeded = loadState();
    seeded.driverSession.answers = {};
    seeded.driverSession.integrity = {};
    seeded.driverSession.submitted = false;
    seeded.driverSession.view = "welcome";
    seeded.driverSession.showQuestionHint = false;
    seeded.driverSession.academy = normaliseAcademyState(null);
    saveState(seeded);
  }
  const state = loadState();
  const next = state.driverSession;
  if (review === "academy" || review === "academy-home") next.view = "academy-home";
  if (review === "academy-lesson") { next.view = "academy-lesson"; next.academy = { ...normaliseAcademyState(next.academy), currentLessonId: "vip-discretion" }; }
  if (review === "academy-practice") { next.view = "academy-practice"; next.academy = { ...normaliseAcademyState(next.academy), currentLessonId: "vip-discretion", selectedAnswer: null, result: null }; }
  if (review === "academy-practice-selected") { next.view = "academy-practice"; next.academy = { ...normaliseAcademyState(next.academy), currentLessonId: "vip-discretion", selectedAnswer: "request_through_vl", result: null }; }
  if (review === "academy-correct") { next.view = "academy-feedback"; next.academy = { ...normaliseAcademyState(next.academy), currentLessonId: "vip-discretion", selectedAnswer: "request_through_vl", result: "correct" }; }
  if (review === "academy-incorrect") { next.view = "academy-feedback"; next.academy = { ...normaliseAcademyState(next.academy), currentLessonId: "vip-discretion", selectedAnswer: "give_card", result: "incorrect" }; }
  if (review === "welcome") next.view = "welcome";
  if (review === "journey") next.view = "journey";
  if (review === "question") { next.view = "section"; next.sectionId = "background"; next.questionIndex = 0; }
  if (review === "rates") {
    next.view = "section";
    next.sectionId = "commercial";
    next.questionIndex = 0;
    ui.openRateGroup = params.get("group") ? `luxury:${params.get("group")}` : "";
    next.answers = {
      ...next.answers,
      q17: {
        ratePreference: "own",
        vatRegistered: false,
        vehicleCategoryIds: ["luxury"],
        ratesByCategory: { luxury: { hourly_rate: 5000, half_day_5_hours: 25000, additional_mileage: 300 } },
      },
    };
  }
  if (review === "airports") {
    next.view = "section";
    next.sectionId = "skills";
    next.questionIndex = visibleQuestions(questionsForSection("skills"), next.answers).findIndex((item) => item.id === "q24");
    ui.openAirport = params.get("airport") || "";
  }
  if (review === "availability") { next.view = "section"; next.sectionId = "operations"; next.questionIndex = visibleQuestions(questionsForSection("operations"), next.answers).findIndex((item) => item.id === "q27"); }
  if (review === "integrity") { next.view = "integrity"; next.integrityIndex = 0; }
  if (review === "complete") {
    next.submitted = true;
    next.view = "complete";
    if (!Object.keys(next.answers).length) {
      next.answers = { q01: "years_5_9", q17: { ratePreference: "operator", vatRegistered: false } };
    }
  }
  state.driverSession = next;
  saveState(state);
}

if (!loadState().driverSession) {
  const state = loadState();
  saveState(state);
}
applyReviewQuery();
render();
