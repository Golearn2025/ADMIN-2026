import { createAdminClient } from "@/lib/supabase/admin";
import type { DriverRecord } from "../types";
import { createMemoryStore, SYNTHETIC_DRIVERS } from "./memory";
import { withLocalPersistence } from "./persist";
import { createSupabaseStore } from "./supabase";
import type { ProfileStore } from "./types";

export function createHybridStore(seedSynthetic = true): ProfileStore {
  const memory = withLocalPersistence(
    createMemoryStore(seedSynthetic ? SYNTHETIC_DRIVERS : [])
  );
  const lookup = createAdminClient() ? createSupabaseStore() : null;

  async function findLiveDrivers(email: string): Promise<DriverRecord[]> {
    if (!lookup) return [];
    try {
      return await lookup.findDriversByEmail(email);
    } catch {
      return [];
    }
  }

  async function getLiveDriver(driverId: string): Promise<DriverRecord | null> {
    if (!lookup) return null;
    try {
      return await lookup.getDriverById(driverId);
    } catch {
      return null;
    }
  }

  return {
    ...memory,
    dataMode() {
      return "memory";
    },
    async findDriversByEmail(email: string) {
      const live = await findLiveDrivers(email);
      if (live.length > 0) {
        for (const driver of live) memory.rememberDriver(driver);
        return live;
      }
      return memory.findDriversByEmail(email);
    },
    async getDriverById(driverId: string) {
      const live = await getLiveDriver(driverId);
      if (live) {
        memory.rememberDriver(live);
        return live;
      }
      return memory.getDriverById(driverId);
    },
    async getAdminProfile(driverId: string) {
      await this.getDriverById(driverId);
      return memory.getAdminProfile(driverId);
    },
  };
}
