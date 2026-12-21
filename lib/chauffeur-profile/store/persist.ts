import { mkdirSync, readFileSync, writeFileSync } from "fs";
import path from "path";
import type { ProfileStore } from "./types";

const PERSIST_PATH = path.join(process.cwd(), ".data", "chauffeur-profile-store.json");

type PersistableStore = ProfileStore & {
  state?: Record<string, unknown>;
};

export function hydrateMemoryState(state: Record<string, unknown>) {
  try {
    const raw = readFileSync(PERSIST_PATH, "utf8");
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    for (const key of Object.keys(state)) {
      if (key in parsed) state[key] = parsed[key];
    }
  } catch {
    // First run or unreadable local cache.
  }
}

export function persistMemoryState(state: Record<string, unknown>) {
  mkdirSync(path.dirname(PERSIST_PATH), { recursive: true });
  writeFileSync(PERSIST_PATH, JSON.stringify(state, null, 2));
}

export function withLocalPersistence<T extends PersistableStore>(store: T): T {
  if (!store.state || process.env.NODE_ENV === "test") return store;
  hydrateMemoryState(store.state);

  const persist = () => persistMemoryState(store.state as Record<string, unknown>);
  const wrap = <A extends unknown[], R>(fn: (...args: A) => Promise<R>) => {
    return async (...args: A) => {
      const result = await fn(...args);
      persist();
      return result;
    };
  };

  if ("rememberDriver" in store && typeof (store as { rememberDriver?: unknown }).rememberDriver === "function") {
    const remember = (store as { rememberDriver: (driver: unknown) => void }).rememberDriver.bind(store);
    (store as { rememberDriver: (driver: unknown) => void }).rememberDriver = (driver: unknown) => {
      remember(driver);
      persist();
    };
  }
  store.ensureProfileAndOpenCycle = wrap(store.ensureProfileAndOpenCycle.bind(store));
  store.createSession = wrap(store.createSession.bind(store));
  store.saveDraft = wrap(store.saveDraft.bind(store));
  store.submit = wrap(store.submit.bind(store));
  store.reopen = wrap(store.reopen.bind(store));
  store.markReviewed = wrap(store.markReviewed.bind(store));
  store.addAdminNote = wrap(store.addAdminNote.bind(store));
  store.saveIntelligenceSnapshot = wrap(store.saveIntelligenceSnapshot.bind(store));
  store.backfillIntelligence = wrap(store.backfillIntelligence.bind(store));
  store.audit = wrap(store.audit.bind(store));
  store.invalidateCycleSessions = wrap(store.invalidateCycleSessions.bind(store));
  return store;
}
