import { loadState, saveState } from "../js/store.mjs";
import { QUESTIONS, INTEGRITY_SCENARIOS, VEHICLE_CATEGORIES } from "../js/definitions.mjs";
import { formatAnswer, humanLabel, integrityChoiceLabel } from "../js/labels.mjs";
import { fieldMeta, formatRequestedRate } from "../js/presentation.mjs";

const app = document.getElementById("app");
const ui = {
  search: "",
  status: "",
  vehicle: "",
  language: "",
  experience: "",
  specialist: "",
  availability: "",
  review: "",
  sortKey: "profileStatus",
  sortDir: "asc",
  page: 1,
  pageSize: 8,
  openId: null,
  tab: "summary",
  filtersOpen: false,
  noteOpen: false,
};

const FILTERS = [
  ["status", "Profile status", ["", "not_started", "in_progress", "submitted", "reviewed", "requires_review"]],
  ["vehicle", "Vehicle category", ["", "executive", "luxury", "elite", "suv", "elite_suv", "mpv", "sprinter"]],
  ["language", "Language", ["", "en", "fr", "ro"]],
  ["experience", "Experience", ["", "years_1_2", "years_3_4", "years_5_9", "years_10_14", "years_15_plus"]],
  ["specialist", "Specialisation", ["", "airport_transfers", "corporate_travel", "vip_red_carpet"]],
  ["availability", "Availability", ["", "Flexible", "Weekday daytime"]],
  ["review", "Integrity review", ["", "requires_review", "clear", "not_submitted"]],
];

const COLUMNS = [
  ["name", "Chauffeur"],
  ["vehicle", "Vehicle"],
  ["profileStatus", "Profile status"],
  ["experience", "Declared experience"],
  ["languages", "Languages"],
  ["availability", "Availability"],
  ["integrityStatus", "Integrity review"],
  ["lastUpdated", "Last updated"],
];

const TABS = [
  ["summary", "Professional Summary"],
  ["vehicle", "Vehicle Information"],
  ["experience", "Declared Experience"],
  ["qualifications", "Verified Qualifications"],
  ["languages", "Languages"],
  ["airports", "Airport Knowledge"],
  ["corporate", "Corporate Experience"],
  ["operations", "Operational Preferences"],
  ["commercial", "Commercial Expectations"],
  ["integrity", "Professional Integrity Review"],
  ["training", "Recommended Training"],
  ["history", "Review History"],
];

function formatWhen(value) {
  return new Date(value).toLocaleString("en-GB", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[char]));
}

function languageList(row) {
  return (row.languages ?? []).map(humanLabel).join(", ") || "Unavailable";
}

function filtered(rows) {
  const priority = { requires_review: 0, submitted: 1, in_progress: 2, not_started: 3, reviewed: 4 };
  return rows.filter((row) => {
    const hay = `${row.name} ${row.vehicle} ${humanLabel(row.vehicleCategory)}`.toLowerCase();
    if (ui.search && !hay.includes(ui.search.toLowerCase())) return false;
    if (ui.status && row.profileStatus !== ui.status) return false;
    if (ui.vehicle && row.vehicleCategory !== ui.vehicle) return false;
    if (ui.language && !(row.languages ?? []).includes(ui.language)) return false;
    if (ui.experience && row.experience !== ui.experience) return false;
    if (ui.specialist && !(row.specialisations ?? []).includes(ui.specialist)) return false;
    if (ui.availability && row.availability !== ui.availability) return false;
    if (ui.review && row.integrityStatus !== ui.review) return false;
    return true;
  }).sort((a, b) => {
    if (ui.sortKey === "profileStatus") {
      const delta = (priority[a.profileStatus] ?? 9) - (priority[b.profileStatus] ?? 9);
      if (delta) return ui.sortDir === "asc" ? delta : -delta;
    }
    const left = String(ui.sortKey === "languages" ? languageList(a) : a[ui.sortKey] ?? "");
    const right = String(ui.sortKey === "languages" ? languageList(b) : b[ui.sortKey] ?? "");
    return ui.sortDir === "asc" ? left.localeCompare(right) : right.localeCompare(left);
  });
}

function counts(rows) {
  return {
    total: rows.length,
    not_started: rows.filter((row) => row.profileStatus === "not_started").length,
    in_progress: rows.filter((row) => row.profileStatus === "in_progress").length,
    submitted: rows.filter((row) => row.profileStatus === "submitted").length,
    reviewed: rows.filter((row) => row.profileStatus === "reviewed").length,
    requires_review: rows.filter((row) => row.profileStatus === "requires_review").length,
  };
}

function filterFields() {
  return FILTERS.map(([id, label, options]) => `
    <label>${label}
      <select data-filter="${id}">
        ${options.map((option) => `<option value="${option}" ${option === ui[id] ? "selected" : ""}>${option ? humanLabel(option) : "All"}</option>`).join("")}
      </select>
    </label>`).join("");
}

function header(title, subtitle, action = "") {
  return `<header class="page-header">
    <div class="brand-row">
      <img src="../assets/vantage-lane-symbol.png" alt="Vantage Lane" />
      <div>
        <h1>${escapeHtml(title)}</h1>
        <p>${escapeHtml(subtitle)}</p>
      </div>
    </div>
    ${action}
  </header>`;
}

function applyReviewQuery() {
  const params = new URLSearchParams(location.search);
  if (params.get("open")) {
    ui.openId = params.get("open");
    ui.tab = params.get("tab") || "summary";
  }
  if (params.get("filters") === "1") ui.filtersOpen = true;
  if (params.get("note") === "1") ui.noteOpen = true;
}

function renderList() {
  const state = loadState();
  const rows = filtered(state.chauffeurs);
  const stats = counts(state.chauffeurs);
  const pages = Math.max(1, Math.ceil(rows.length / ui.pageSize));
  ui.page = Math.min(ui.page, pages);
  const pageRows = rows.slice((ui.page - 1) * ui.pageSize, ui.page * ui.pageSize);
  app.innerHTML = `
    ${header("Professional Profiles", "Phase 1A.1 prototype. Fictional chauffeurs only. Profile review is not compliance approval or account activation.", `<a href="../">Prototype hub</a>`)}
    <main class="shell">
      <section class="stats">
        <div class="stat priority"><strong>${stats.requires_review}</strong><span>Requires review</span></div>
        <div class="stat"><strong>${stats.submitted}</strong><span>Submitted</span></div>
        <div class="stat"><strong>${stats.in_progress}</strong><span>In progress</span></div>
        <div class="stat"><strong>${stats.not_started}</strong><span>Not started</span></div>
        <div class="stat"><strong>${stats.reviewed}</strong><span>Reviewed</span></div>
        <div class="stat"><strong>${stats.total}</strong><span>Total profiles</span></div>
      </section>
      <div class="toolbar">
        <input class="search" id="search" placeholder="Search chauffeurs or vehicles" value="${escapeHtml(ui.search)}" />
        <button class="btn outline filter-toggle" id="open-filters">Filters</button>
      </div>
      <div class="filters">${filterFields()}</div>
      <div class="table-wrap">
        <table>
          <thead><tr>
            ${COLUMNS.map(([key, label]) => `<th data-sort="${key}">${label}</th>`).join("")}
            <th>Actions</th>
          </tr></thead>
          <tbody>
            ${pageRows.map((row) => `<tr>
              <td>${escapeHtml(row.name)}</td>
              <td>${escapeHtml(row.vehicle)}<br /><span class="badge">${humanLabel(row.vehicleCategory)}</span></td>
              <td><span class="badge ${row.profileStatus === "requires_review" ? "review" : ""}">${humanLabel(row.profileStatus)}</span></td>
              <td>${humanLabel(row.experience)}</td>
              <td class="col-secondary">${escapeHtml(languageList(row))}</td>
              <td class="col-secondary">${escapeHtml(row.availability)}</td>
              <td><span class="badge ${row.integrityStatus === "requires_review" ? "review" : ""}">${humanLabel(row.integrityStatus)}</span></td>
              <td class="col-secondary">${formatWhen(row.lastUpdated)}</td>
              <td><button class="btn outline" data-open="${row.id}">Open profile</button></td>
            </tr>`).join("")}
          </tbody>
        </table>
      </div>
      <div class="cards">
        ${pageRows.map((row) => `<article class="record">
          <h2>${escapeHtml(row.name)}</h2>
          <p>${escapeHtml(row.vehicle)} · ${humanLabel(row.profileStatus)}</p>
          <p>${humanLabel(row.experience)} · ${escapeHtml(languageList(row))}</p>
          <p><span class="badge ${row.integrityStatus === "requires_review" ? "review" : ""}">${humanLabel(row.integrityStatus)}</span></p>
          <button class="btn" data-open="${row.id}">Open profile</button>
        </article>`).join("")}
      </div>
      <div class="toolbar">
        <button class="btn outline" id="prev">Previous</button>
        <span>Page ${ui.page} of ${pages} · ${rows.length} chauffeurs</span>
        <button class="btn outline" id="next">Next</button>
      </div>
    </main>
    <div class="drawer ${ui.filtersOpen ? "open" : ""}" id="filter-drawer">
      <div class="drawer-panel">
        <h2>Filters</h2>
        <div class="filters" style="display:grid">${filterFields()}</div>
        <button class="btn" id="close-filters">Show results</button>
      </div>
    </div>
  `;
  document.getElementById("search").oninput = (event) => { ui.search = event.target.value; ui.page = 1; renderList(); document.getElementById("search")?.focus(); };
  bindFilters();
  app.querySelectorAll("[data-sort]").forEach((headerCell) => {
    headerCell.onclick = () => {
      if (ui.sortKey === headerCell.dataset.sort) ui.sortDir = ui.sortDir === "asc" ? "desc" : "asc";
      else { ui.sortKey = headerCell.dataset.sort; ui.sortDir = "asc"; }
      renderList();
    };
  });
  app.querySelectorAll("[data-open]").forEach((button) => {
    button.onclick = () => { ui.openId = button.dataset.open; ui.tab = "summary"; renderDetail(); };
  });
  document.getElementById("prev").onclick = () => { ui.page = Math.max(1, ui.page - 1); renderList(); };
  document.getElementById("next").onclick = () => { ui.page += 1; renderList(); };
  document.getElementById("open-filters")?.addEventListener("click", () => { ui.filtersOpen = true; renderList(); });
  document.getElementById("close-filters")?.addEventListener("click", () => { ui.filtersOpen = false; renderList(); });
}

function bindFilters() {
  app.querySelectorAll("[data-filter]").forEach((field) => {
    field.onchange = () => { ui[field.dataset.filter] = field.value; ui.page = 1; renderList(); };
  });
}

function fact(label, value, kind) {
  return `<div><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong><div class="tag">${escapeHtml(kind)}</div></div>`;
}

function questionFact(answers, id, kind = "Declared") {
  const question = QUESTIONS.find((item) => item.id === id);
  return fact(question?.prompt ?? id, formatAnswer(id, answers), answers?.[id] == null ? "Unavailable" : kind);
}

function renderDetail() {
  const state = loadState();
  const row = state.chauffeurs.find((item) => item.id === ui.openId);
  if (!row) return renderList();
  app.innerHTML = `
    ${header(row.name, `${row.vehicle} · ${humanLabel(row.profileStatus)} · Profile review only`, `<button class="btn outline" id="back">Back to list</button>`)}
    <main class="shell">
      <div class="toolbar">
        <button class="btn" data-action="review">Review profile</button>
        <button class="btn outline" data-action="note">Add internal note</button>
        <button class="btn outline" data-action="clarify">Request clarification</button>
        <button class="btn outline" data-action="reopen">Reopen questionnaire</button>
        <button class="btn outline" data-action="reviewed">Mark reviewed</button>
      </div>
      <div class="tabs">${TABS.map(([id, label]) => `<button class="btn outline" data-tab="${id}" aria-selected="${ui.tab === id}">${label}</button>`).join("")}</div>
      <section class="stat">${detailBody(row)}</section>
    </main>
    <div class="modal ${ui.noteOpen ? "open" : ""}">
      <div class="modal-panel">
        <h2>Internal note</h2>
        <textarea id="note-text" rows="5" placeholder="Visible to Academy reviewers only"></textarea>
        <div class="toolbar">
          <button class="btn" id="save-note">Save note</button>
          <button class="btn outline" id="cancel-note">Cancel</button>
        </div>
      </div>
    </div>
  `;
  document.getElementById("back").onclick = () => { ui.openId = null; renderList(); };
  app.querySelectorAll("[data-tab]").forEach((button) => {
    button.onclick = () => { ui.tab = button.dataset.tab; renderDetail(); };
  });
  app.querySelectorAll("[data-action]").forEach((button) => {
    button.onclick = () => applyAction(row.id, button.dataset.action);
  });
  document.getElementById("cancel-note")?.addEventListener("click", () => { ui.noteOpen = false; renderDetail(); });
  document.getElementById("save-note")?.addEventListener("click", () => {
    const note = document.getElementById("note-text").value.trim();
    ui.noteOpen = false;
    if (note) applyAction(row.id, "note", note);
    else renderDetail();
  });
}

function detailBody(row) {
  const answers = row.answers ?? {};
  const hasAnswers = Object.keys(answers).length > 0;
  if (ui.tab === "summary") {
    return `<div class="profile-grid"><div class="kv">
      ${fact("Chauffeur", row.name, "Declared")}
      ${fact("Profile status", humanLabel(row.profileStatus), "Assessed")}
      ${fact("Declared experience", humanLabel(row.experience), "Declared")}
      ${fact("Languages", languageList(row), "Declared")}
      ${fact("Specialisations", (row.specialisations ?? []).map(humanLabel).join(", ") || "Unavailable", "Declared")}
      ${fact("Integrity review", humanLabel(row.integrityStatus), "Assessed")}
    </div><div class="kv">
      ${fact("Requested rates", humanLabel(row.requestedRatesStatus), "Declared")}
      ${fact("Availability", row.availability || "Unavailable", "Declared")}
      ${fact("Last updated", formatWhen(row.lastUpdated), "Assessed")}
      <p>This view does not approve documents, activate an account, or confirm legal eligibility.</p>
    </div></div>`;
  }
  if (ui.tab === "vehicle") {
    return `<div class="kv">
      ${fact("Vehicle", row.vehicle || "Unavailable", "Declared")}
      ${fact("Category", humanLabel(row.vehicleCategory), "Declared")}
      ${fact("Vehicle documents", "Unavailable in this prototype", "Unavailable")}
    </div>`;
  }
  if (ui.tab === "experience") {
    if (!hasAnswers) return `<p>Detailed questionnaire answers are unavailable for this fictional record. Summary experience remains declared only.</p>${fact("Declared experience", humanLabel(row.experience), "Declared")}`;
    return `<div class="kv">
      ${questionFact(answers, "q21")}
      ${questionFact(answers, "q22")}
      ${questionFact(answers, "q01")}
      ${questionFact(answers, "q02")}
      ${questionFact(answers, "q23")}
      ${questionFact(answers, "q03")}
      ${questionFact(answers, "q04")}
    </div>`;
  }
  if (ui.tab === "qualifications") {
    const declared = answers.q06 ? formatAnswer("q06", answers) : "Unavailable";
    return `<div class="kv">
      ${fact("Declared qualifications", declared, answers.q06 ? "Declared" : "Unavailable")}
      ${fact("Verified qualifications", "No verified qualification is recorded in this prototype.", "Unavailable")}
    </div><p>Declared training is not treated as verified evidence.</p>`;
  }
  if (ui.tab === "languages") {
    return `<div class="kv">${fact("Languages", answers.q05 ? formatAnswer("q05", answers) : languageList(row), "Declared")}</div>`;
  }
  if (ui.tab === "airports") {
    return answers.q24
      ? `<div class="kv">${fact("Airport knowledge", formatAnswer("q24", answers), "Declared")}</div>`
      : `<p>Airport knowledge is unavailable for this record.</p>`;
  }
  if (ui.tab === "corporate") {
    if (!hasAnswers) return `<p>Corporate experience answers are unavailable.</p>`;
    return `<div class="kv">${questionFact(answers, "q25")}${questionFact(answers, "q25_detail")}${questionFact(answers, "q26")}</div>`;
  }
  if (ui.tab === "operations") {
    if (!hasAnswers) return `<div class="kv">${fact("Availability", row.availability || "Unavailable", "Declared")}</div>`;
    return `<div class="kv">
      ${questionFact(answers, "q11")}
      ${questionFact(answers, "q27")}
      ${questionFact(answers, "q15")}
      ${questionFact(answers, "q14")}
      ${questionFact(answers, "q16")}
    </div>`;
  }
  if (ui.tab === "commercial") {
    const rates = answers.q17;
    if (!rates) return `<div class="kv">${fact("Requested rates", humanLabel(row.requestedRatesStatus), row.requestedRatesStatus ? "Declared" : "Unavailable")}</div><p>Informational only. Not a Vantage Lane contractual rate.</p>`;
    const categories = rates.vehicleCategoryIds ?? [];
    return `<div class="kv">
      ${fact("Rate preference", formatAnswer("q17", answers), "Declared")}
      ${fact("VAT registered", rates.vatRegistered === true ? "Yes" : rates.vatRegistered === false ? "No" : "Unavailable", "Declared")}
    </div>
    ${categories.map((categoryId) => {
      const category = VEHICLE_CATEGORIES.find((item) => item.id === categoryId)?.name ?? humanLabel(categoryId);
      const entries = Object.entries(rates.ratesByCategory?.[categoryId] ?? {}).filter(([, amount]) => typeof amount === "number");
      return `<h3>${escapeHtml(category)}</h3><div class="kv">${entries.map(([fieldId, amount]) => fact(fieldMeta(fieldId).label, formatRequestedRate(fieldId, amount), "Declared")).join("") || "<p>No amounts entered.</p>"}</div>`;
    }).join("")}
    <p>Requested rates are informational and subject to separate commercial terms. They are not contractual Vantage Lane prices.</p>`;
  }
  if (ui.tab === "integrity") {
    const integrity = row.integrity ?? {};
    if (!Object.keys(integrity).length) return `<div class="kv">${fact("Integrity review", humanLabel(row.integrityStatus), "Assessed")}</div><p>Scenario responses are unavailable. No automatic rejection, suspension or dispatch restriction.</p>`;
    return `<div class="kv">
      ${fact("Internal review indicator", humanLabel(row.integrityStatus), "Assessed")}
      ${INTEGRITY_SCENARIOS.map((scenario) => fact(scenario.title, integrityChoiceLabel(scenario.id, integrity[scenario.id]?.choice), integrity[scenario.id]?.choice ? "Assessed" : "Unavailable")).join("")}
    </div><p>No score is shown. No automatic rejection, suspension or dispatch restriction.</p>`;
  }
  if (ui.tab === "training") {
    const requested = answers.q30 ? formatAnswer("q30", answers) : "Unavailable";
    return `<div class="kv">
      ${fact("Specialisations requested by the chauffeur", requested, answers.q30 ? "Declared" : "Unavailable")}
      ${fact("Recommended Academy training", "Recommendation is not generated automatically in this prototype.", "Unavailable")}
    </div>`;
  }
  return `<div>
    <h3>Internal notes</h3>
    ${(row.notes ?? []).map((note) => `<p class="note">${escapeHtml(note)}</p>`).join("") || "<p>No internal notes.</p>"}
    <h3>History</h3>
    ${(row.history ?? []).map((item) => `<p>${escapeHtml(formatWhen(item.at))} · ${escapeHtml(item.actor)} · ${escapeHtml(item.action)}</p>`).join("") || "<p>No history.</p>"}
  </div>`;
}

function applyAction(id, action, noteText) {
  const state = loadState();
  const row = state.chauffeurs.find((item) => item.id === id);
  const stamp = new Date().toISOString();
  if (action === "note") {
    if (!noteText) { ui.noteOpen = true; renderDetail(); return; }
    row.notes = [...(row.notes ?? []), noteText];
  }
  if (action === "clarify") row.history.push({ at: stamp, action: "Clarification requested", actor: "Academy reviewer" });
  if (action === "reopen") {
    row.profileStatus = "in_progress";
    row.history.push({ at: stamp, action: "Questionnaire reopened", actor: "Academy reviewer" });
  }
  if (action === "reviewed" || action === "review") {
    row.profileStatus = "reviewed";
    row.integrityStatus = row.integrityStatus === "requires_review" ? "reviewed" : row.integrityStatus;
    row.history.push({ at: stamp, action: action === "review" ? "Profile reviewed" : "Marked reviewed", actor: "Academy reviewer" });
  }
  row.lastUpdated = stamp;
  saveState(state);
  renderDetail();
}

applyReviewQuery();
if (ui.openId) renderDetail();
else renderList();
