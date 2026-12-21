import { createHybridStore } from "./hybrid";
import { createMemoryStore, SYNTHETIC_DRIVERS } from "./memory";
import { createSupabaseStore } from "./supabase";
import type { ProfileStore } from "./types";

const STORE_REV = 5;

const globalStore = globalThis as typeof globalThis & {
  __vlProfileStore?: ProfileStore;
  __vlProfileStoreRev?: number;
};

export function getProfileDataMode(): "memory" | "supabase" {
  const configured = process.env.CHAUFFEUR_PROFILE_DATA_MODE?.toLowerCase();
  if (configured === "supabase" || configured === "memory") return configured;
  return process.env.NODE_ENV === "production" ? "supabase" : "memory";
}

export function getProfileStore(): ProfileStore {
  if (
    globalStore.__vlProfileStore &&
    globalStore.__vlProfileStoreRev === STORE_REV
  ) {
    return globalStore.__vlProfileStore;
  }

  if (getProfileDataMode() === "supabase") {
    globalStore.__vlProfileStore = createSupabaseStore();
    globalStore.__vlProfileStoreRev = STORE_REV;
    return globalStore.__vlProfileStore;
  }

  const seedSynthetic = process.env.CHAUFFEUR_PROFILE_SEED_SYNTHETIC !== "false";
  if (process.env.CHAUFFEUR_PROFILE_LIVE_DRIVERS === "false") {
    globalStore.__vlProfileStore = createMemoryStore(seedSynthetic ? SYNTHETIC_DRIVERS : []);
    globalStore.__vlProfileStoreRev = STORE_REV;
    return globalStore.__vlProfileStore;
  }

  globalStore.__vlProfileStore = createHybridStore(seedSynthetic);
  globalStore.__vlProfileStoreRev = STORE_REV;
  return globalStore.__vlProfileStore;
}

export function setProfileStoreForTests(store: ProfileStore) {
  globalStore.__vlProfileStore = store;
  globalStore.__vlProfileStoreRev = STORE_REV;
}
