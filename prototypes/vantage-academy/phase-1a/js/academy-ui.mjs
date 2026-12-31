import { loadState, saveState } from "./store.mjs";
import { ACADEMY_COURSE, ACADEMY_LESSONS, lessonById, mediaById } from "./academy-content.mjs";
import { academyProgress, assessPractice, completeLesson, normaliseAcademyState } from "./academy-assessment.mjs";
import {
  AcademyAnswerOption, AcademyCompletion, AcademyFeedback, AcademyHeader, AcademyHeroImage,
  AcademyInstruction, AcademyLessonRow, AcademyPrimaryButton, AcademyProgress, AcademyPrompt, AcademyQuote,
  AcademySegmentedProgress, academyDock, escapeHtml, initialsFor,
} from "./academy-components.mjs";

function session() {
  return loadState().driverSession;
}

function academyOf(current) {
  return normaliseAcademyState(current.academy);
}

function persistAcademy(mutator) {
  const state = loadState();
  const next = mutator(structuredClone(state.driverSession));
  next.academy = academyOf(next);
  state.driverSession = next;
  saveState(state);
  return next;
}

function reviewBar(theme) {
  if (new URLSearchParams(location.search).get("bare") === "1") return "";
  return `<div class="review-bar" role="group" aria-label="Prototype review controls">
    <span>Prototype review</span>
    <button type="button" data-theme-choice="concept-c" aria-pressed="${theme === "concept-c"}">C</button>
    <button type="button" data-theme-choice="concept-a" aria-pressed="${theme === "concept-a"}">A</button>
    <button type="button" data-theme-choice="concept-b" aria-pressed="${theme === "concept-b"}">B</button>
  </div>`;
}

function shell(inner, dock, theme) {
  return `${reviewBar(theme)}<div class="shell academy-shell">${inner}</div>${dock}`;
}

export function renderAcademy(app, { theme, onTheme, onExitToWelcome }) {
  const current = session();
  const academy = academyOf(current);
  const view = current.view;
  if (view === "academy-lesson") return renderLesson(app, current, academy, theme, onTheme, onExitToWelcome);
  if (view === "academy-practice") return renderPractice(app, current, academy, theme, onTheme, onExitToWelcome);
  if (view === "academy-feedback") return renderFeedback(app, current, academy, theme, onTheme, onExitToWelcome);
  return renderHome(app, current, academy, theme, onTheme, onExitToWelcome);
}

function bindReview(app, onTheme) {
  app.querySelectorAll("[data-theme-choice]").forEach((button) => {
    button.onclick = () => onTheme(button.dataset.themeChoice);
  });
}

function renderHome(app, current, academy, theme, onTheme, onExitToWelcome) {
  const progress = academyProgress(academy);
  const media = mediaById("welcome");
  const upNext = ACADEMY_LESSONS.filter((lesson) => !academy.completedLessonIds.includes(lesson.id));
  app.innerHTML = shell(`
    ${AcademyHeader({ mode: "home", initials: initialsFor(current.displayName) })}
    <h1 class="page-title">My Academy</h1>
    <p class="support">Welcome back, ${escapeHtml(current.displayName.split(" ")[0])}.</p>
    ${AcademyHeroImage(media, { className: "academy-hero-home" })}
    <div class="course-block">
      <div class="course-meta">
        <h2>${escapeHtml(ACADEMY_COURSE.title)}</h2>
        <p>${escapeHtml(progress.label)}</p>
        <strong>${progress.percent}%</strong>
      </div>
      ${AcademyProgress(progress)}
    </div>
    <h2 class="section-title">Up next</h2>
    <div class="lesson-list">
      ${upNext.map((lesson) => AcademyLessonRow({ id: lesson.id, title: lesson.title, iconName: lesson.icon })).join("") || `<p class="support">The demonstration lessons in this prototype are complete.</p>`}
    </div>
    <div class="academy-inline-action">
      ${AcademyPrimaryButton({ id: "continue-lesson", label: "Continue lesson" })}
    </div>
  `, academyDock(AcademyPrimaryButton({ id: "continue-lesson-dock", label: "Continue lesson" })), theme);
  bindReview(app, onTheme);
  const openLesson = (lessonId = "vip-discretion") => {
    persistAcademy((next) => {
      next.view = "academy-lesson";
      next.academy = { ...academyOf(next), currentLessonId: lessonId, selectedAnswer: null, result: null };
      return next;
    });
    renderAcademy(app, { theme, onTheme, onExitToWelcome });
  };
  app.querySelectorAll("[data-lesson]").forEach((button) => {
    button.onclick = () => openLesson(button.dataset.lesson);
  });
  document.getElementById("continue-lesson").onclick = () => openLesson(upNext[0]?.id ?? "vip-discretion");
  document.getElementById("continue-lesson-dock").onclick = () => openLesson(upNext[0]?.id ?? "vip-discretion");
}

function renderLesson(app, current, academy, theme, onTheme, onExitToWelcome) {
  const lesson = lessonById(academy.currentLessonId);
  const media = mediaById(lesson.mediaId);
  const filled = Math.max(1, Math.round((lesson.number / ACADEMY_COURSE.totalLessons) * 7));
  app.innerHTML = shell(`
    ${AcademyHeader({ mode: "lesson" })}
    ${AcademySegmentedProgress({ total: 7, filled })}
    <p class="kicker">LESSON ${String(lesson.number).padStart(2, "0")} / ${lesson.minutes} MIN</p>
    <h1 class="lesson-title-main">${escapeHtml(lesson.title)}</h1>
    ${AcademyHeroImage(media, { className: lesson.mediaId === "interior" ? "academy-hero-interior" : "" })}
    <p class="statement">${escapeHtml(lesson.statement)}</p>
    <div class="instruction-list">
      ${lesson.instructions.map((item) => AcademyInstruction(item)).join("")}
    </div>
    <div class="academy-inline-action">
      ${AcademyPrimaryButton({ id: "try-scenario", label: lesson.practice ? "Try a scenario" : "Return to Academy" })}
    </div>
  `, academyDock(AcademyPrimaryButton({ id: "try-scenario-dock", label: lesson.practice ? "Try a scenario" : "Return to Academy" })), theme);
  bindReview(app, onTheme);
  const goBack = () => {
    persistAcademy((next) => { next.view = "academy-home"; return next; });
    renderAcademy(app, { theme, onTheme, onExitToWelcome });
  };
  const goNext = () => {
    persistAcademy((next) => {
      next.view = lesson.practice ? "academy-practice" : "academy-home";
      next.academy = { ...academyOf(next), selectedAnswer: null, result: null };
      return next;
    });
    renderAcademy(app, { theme, onTheme, onExitToWelcome });
  };
  document.getElementById("academy-back").onclick = goBack;
  document.getElementById("academy-exit").onclick = () => {
    persistAcademy((next) => { next.view = "academy-home"; return next; });
    onExitToWelcome("Progress saved. You may leave and return.");
  };
  document.getElementById("try-scenario").onclick = goNext;
  document.getElementById("try-scenario-dock").onclick = goNext;
}

function renderPractice(app, current, academy, theme, onTheme, onExitToWelcome) {
  const lesson = lessonById(academy.currentLessonId);
  const practice = lesson.practice;
  if (!practice) {
    persistAcademy((next) => { next.view = "academy-home"; return next; });
    return renderAcademy(app, { theme, onTheme, onExitToWelcome });
  }
  const selected = academy.selectedAnswer;
  const filled = Math.max(1, Math.round((lesson.number / ACADEMY_COURSE.totalLessons) * 7));
  app.innerHTML = shell(`
    ${AcademyHeader({ mode: "lesson" })}
    ${AcademySegmentedProgress({ total: 7, filled })}
    <p class="kicker">${escapeHtml(practice.label)}</p>
    <h1 class="lesson-title-main">${escapeHtml(practice.heading)}</h1>
    ${AcademyQuote({ quote: practice.quote })}
    ${AcademyPrompt({ text: practice.prompt })}
    <div class="answer-list">
      ${practice.answers.map((answer) => AcademyAnswerOption({ id: answer.id, label: answer.label, selected: selected === answer.id })).join("")}
    </div>
    <div class="academy-inline-action">
      ${AcademyPrimaryButton({ id: "check-answer", label: "Check answer", disabled: !selected })}
    </div>
  `, academyDock(AcademyPrimaryButton({ id: "check-answer-dock", label: "Check answer", disabled: !selected })), theme);
  bindReview(app, onTheme);
  app.querySelectorAll("[data-answer]").forEach((button) => {
    button.onclick = () => {
      persistAcademy((next) => {
        next.academy = { ...academyOf(next), selectedAnswer: button.dataset.answer, result: null };
        return next;
      });
      renderAcademy(app, { theme, onTheme, onExitToWelcome });
    };
  });
  const check = () => {
    const live = academyOf(session());
    if (!live.selectedAnswer) return;
    const result = assessPractice(live.currentLessonId, live.selectedAnswer);
    persistAcademy((next) => {
      next.view = "academy-feedback";
      next.academy = { ...academyOf(next), result: result.correct ? "correct" : "incorrect", attempts: academyOf(next).attempts + 1 };
      return next;
    });
    renderAcademy(app, { theme, onTheme, onExitToWelcome });
  };
  document.getElementById("academy-back").onclick = () => {
    persistAcademy((next) => { next.view = "academy-lesson"; return next; });
    renderAcademy(app, { theme, onTheme, onExitToWelcome });
  };
  document.getElementById("academy-exit").onclick = () => {
    persistAcademy((next) => { next.view = "academy-home"; return next; });
    onExitToWelcome("Progress saved. You may leave and return.");
  };
  document.getElementById("check-answer").onclick = check;
  document.getElementById("check-answer-dock").onclick = check;
}

function renderFeedback(app, current, academy, theme, onTheme, onExitToWelcome) {
  const lesson = lessonById(academy.currentLessonId);
  const result = assessPractice(lesson.id, academy.selectedAnswer);
  const correct = academy.result === "correct" || result.correct;
  app.innerHTML = shell(`
    ${AcademyHeader({ mode: "lesson" })}
    <p class="kicker">PRACTICE / 1 OF 1</p>
    ${correct ? AcademyCompletion({ name: current.displayName.split(" ")[0] }) : `<h1 class="lesson-title-main">Please try again</h1>`}
    ${AcademyFeedback({ ...result, correct })}
    <div class="feedback-secondary">
      <button type="button" class="academy-secondary" id="review-lesson">Review lesson</button>
      ${correct ? "" : `<button type="button" class="academy-secondary" id="continue-academy">Continue</button>`}
    </div>
    <div class="feedback-actions academy-inline-action">
      ${correct ? "" : `<button type="button" class="academy-secondary" id="try-again">Try again</button>`}
      ${correct ? AcademyPrimaryButton({ id: "continue-academy", label: "Continue" }) : ""}
    </div>
  `, academyDock(correct
    ? AcademyPrimaryButton({ id: "continue-academy-dock", label: "Continue" })
    : `<button type="button" class="academy-secondary" id="try-again-dock">Try again</button>`), theme);
  bindReview(app, onTheme);
  const retry = () => {
    persistAcademy((next) => {
      next.view = "academy-practice";
      next.academy = { ...academyOf(next), selectedAnswer: null, result: null };
      return next;
    });
    renderAcademy(app, { theme, onTheme, onExitToWelcome });
  };
  const review = () => {
    persistAcademy((next) => { next.view = "academy-lesson"; return next; });
    renderAcademy(app, { theme, onTheme, onExitToWelcome });
  };
  const finish = () => {
    persistAcademy((next) => {
      if (correct) next.academy = completeLesson(academyOf(next), lesson.id);
      else next.academy = { ...academyOf(next), selectedAnswer: null, result: null };
      next.view = "academy-home";
      return next;
    });
    renderAcademy(app, { theme, onTheme, onExitToWelcome });
  };
  document.getElementById("academy-back").onclick = review;
  document.getElementById("academy-exit").onclick = () => {
    persistAcademy((next) => { next.view = "academy-home"; return next; });
    onExitToWelcome("Progress saved. You may leave and return.");
  };
  document.getElementById("try-again")?.addEventListener("click", retry);
  document.getElementById("try-again-dock")?.addEventListener("click", retry);
  document.getElementById("review-lesson").onclick = review;
  document.getElementById("continue-academy")?.addEventListener("click", finish);
  document.getElementById("continue-academy-dock")?.addEventListener("click", finish);
}
