import { STORE_KEY } from "./definitions.mjs";
import { createSeedState } from "./mock-data.mjs";

function memoryFallback() {
  if (!globalThis.__VA_PHASE1A_MEMORY__) {
    globalThis.__VA_PHASE1A_MEMORY__ = createSeedState();
  }
  return globalThis.__VA_PHASE1A_MEMORY__;
}

export function loadState() {
  try {
    const raw = globalThis.localStorage?.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* isolated prototype: ignore corrupt local state */
  }
  return structuredClone(memoryFallback());
}

export function saveState(state) {
  const next = { ...state, updatedAt: new Date().toISOString() };
  globalThis.__VA_PHASE1A_MEMORY__ = next;
  try {
    globalThis.localStorage?.setItem(STORE_KEY, JSON.stringify(next));
  } catch {
    /* memory fallback already updated */
  }
  return next;
}

export function resetState(scenarioId = "new") {
  const seed = createSeedState(scenarioId);
  return saveState(seed);
}

export function updateDriverSession(mutator) {
  const state = loadState();
  const session = mutator(structuredClone(state.driverSession));
  state.driverSession = session;
  return saveState(state);
}

export function applyDriverSubmission(session) {
  const state = loadState();
  const chauffeurId = session.chauffeurId;
  const review = session.integrityReview;
  const existing = state.chauffeurs.find((row) => row.id === chauffeurId);
  const patch = {
    profileStatus: review?.requiresReview ? "requires_review" : "submitted",
    integrityStatus: review?.requiresReview ? "requires_review" : "clear",
    requestedRatesStatus: session.answers?.q17 ? "submitted" : "not_started",
    lastUpdated: new Date().toISOString(),
    answers: session.answers,
    integrity: session.integrity,
    history: [
      ...(existing?.history ?? []),
      { at: new Date().toISOString(), action: "Prototype submission", actor: "Chauffeur" },
    ],
  };
  if (existing) Object.assign(existing, patch);
  else {
    state.chauffeurs.unshift({
      id: chauffeurId,
      name: session.displayName,
      vehicle: session.vehicle,
      vehicleCategory: session.vehicleCategory,
      experience: session.answers?.q01 ?? "—",
      languages: (session.answers?.q05 ?? []).map((item) => item.id),
      specialisations: session.answers?.q04 ?? [],
      availability: session.answers?.q27?.flexible ? "Flexible" : "Usual preferences",
      ...patch,
      notes: [],
    });
  }
  state.driverSession = { ...session, submitted: true, view: "complete" };
  return saveState(state);
}
