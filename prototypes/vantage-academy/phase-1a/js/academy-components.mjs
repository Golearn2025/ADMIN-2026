/** Reusable Academy presentation helpers. Content and assessment stay outside this file. */

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[char]));
}

export function icon(name, size = "nav") {
  return `<span class="icon icon-${escapeHtml(name)} icon-${escapeHtml(size)}" aria-hidden="true"></span>`;
}

export function initialsFor(name) {
  return String(name ?? "AM").split(/\s+/).filter(Boolean).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "AM";
}

export function AcademyHeader({ mode = "home", initials = "AM", backId = "academy-back", exitId = "academy-exit" } = {}) {
  if (mode === "home") {
    return `<header class="academy-header academy-header-home">
      <div class="brand-lockup-row">
        <img class="brand-monogram" src="../assets/vantage-lane-monogram.png" alt="" />
        <span>VANTAGE LANE</span>
      </div>
      <div class="avatar" aria-label="Chauffeur initials ${escapeHtml(initials)}">${escapeHtml(initials)}</div>
    </header>`;
  }
  return `<header class="academy-header academy-header-lesson">
    <button type="button" class="icon-button" id="${escapeHtml(backId)}" aria-label="Back">${icon("chevron-left", "nav")}</button>
    <img class="brand-monogram brand-monogram-centre" src="../assets/vantage-lane-monogram.png" alt="Vantage Lane" />
    <button type="button" class="text-exit" id="${escapeHtml(exitId)}">Save &amp; exit</button>
  </header>`;
}

export function AcademyProgress({ completed, total, percent }) {
  return `<div class="academy-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${completed}" aria-label="${completed} of ${total} lessons">
    <span style="width:${percent}%"></span>
  </div>`;
}

export function AcademySegmentedProgress({ total = 8, filled = 3 }) {
  return `<div class="segmented-progress" aria-hidden="true">${Array.from({ length: total }, (_, index) => `<span class="${index < filled ? "is-filled" : ""}"></span>`).join("")}</div>`;
}

export function AcademyHeroImage(media, { className = "" } = {}) {
  if (!media) return "";
  return `<figure class="academy-hero ${className}">
    <picture>
      <source srcset="${escapeHtml(media.webp)}" type="image/webp" />
      <img src="${escapeHtml(media.jpg)}" alt="${escapeHtml(media.alt)}" />
    </picture>
  </figure>`;
}

export function AcademyLessonRow({ id, title, iconName }) {
  return `<button type="button" class="lesson-row" data-lesson="${escapeHtml(id)}">
    <span class="lesson-icon">${icon(iconName, "lesson")}</span>
    <span class="lesson-title">${escapeHtml(title)}</span>
    ${icon("chevron-right", "support")}
  </button>`;
}

export function AcademyInstruction({ tone, title, body }) {
  const iconName = tone === "positive" ? "circle-check" : "circle-x";
  return `<div class="instruction instruction-${escapeHtml(tone)}">
    <span class="instruction-icon">${icon(iconName, "status")}</span>
    <div>
      <strong>${escapeHtml(title)}</strong>
      <p>${escapeHtml(body)}</p>
    </div>
  </div>`;
}

export function AcademyQuote({ quote }) {
  return `<blockquote class="academy-quote">
    <span class="academy-quote-mark" aria-hidden="true">“</span>
    <p>“${escapeHtml(quote)}”</p>
  </blockquote>`;
}

export function AcademyPrompt({ text }) {
  return `<p class="academy-prompt">${escapeHtml(text)}</p>`;
}

export function AcademyAnswerOption({ id, label, selected }) {
  return `<button type="button" class="answer-option" data-answer="${escapeHtml(id)}" aria-pressed="${selected ? "true" : "false"}">
    <span>${escapeHtml(label)}</span>
    <span class="answer-radio" aria-hidden="true"></span>
  </button>`;
}

export function AcademyFeedback({ correct, title, body, approvedReply }) {
  return `<section class="academy-feedback ${correct ? "is-correct" : "is-review"}">
    <div class="feedback-mark">${icon(correct ? "circle-check" : "circle-x", "status")}</div>
    <h2>${escapeHtml(title)}</h2>
    <p>${escapeHtml(body)}</p>
    ${approvedReply ? `<p class="approved-reply"><strong>Approved reply</strong>${escapeHtml(approvedReply)}</p>` : ""}
  </section>`;
}

export function AcademyPrimaryButton({ id, label, disabled = false }) {
  return `<button type="button" class="academy-primary" id="${escapeHtml(id)}" ${disabled ? "disabled" : ""}>
    <span>${escapeHtml(label)}</span>
    ${icon("arrow-right", "support")}
  </button>`;
}

export function AcademyCompletion({ name }) {
  return `<section class="academy-complete">
    <p class="kicker">LESSON COMPLETE</p>
    <h1>VIP discretion</h1>
    <p>Thank you, ${escapeHtml(name)}. This lesson is marked complete in the prototype. It does not award accreditation.</p>
  </section>`;
}

export function academyDock(buttonHtml) {
  return `<div class="dock academy-dock"><div class="dock-inner academy-dock-inner">${buttonHtml}</div></div>`;
}
