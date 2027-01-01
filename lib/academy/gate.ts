/**
 * Academy Admin remains unfinished. Driver and external learner activation stay off.
 * Production builds and production runtime never expose Academy routes,
 * navigation, APIs or fixture storage.
 * Normal development persistence uses the already-applied VL NEW Academy schema
 * through the existing server-side Admin credentials.
 */

export function isAcademyLocalEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  if (process.env.ACADEMY_LOCAL_DEV === "0") return false;
  if (process.env.NODE_ENV === "development") return true;
  return process.env.ACADEMY_LOCAL_DEV === "1";
}

export function shouldPersistAcademyFixtures(): boolean {
  return isAcademyLocalEnabled() && process.env.NODE_ENV !== "production" && !isAcademyHostedRepositoryEnabled();
}

export function isAcademyLocalDatabaseEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  if (!isAcademyLocalEnabled()) return false;
  return process.env.ACADEMY_LOCAL_DATABASE === "1";
}

/**
 * Hosted command repository against the already-applied VL NEW schema.
 * Historical ACADEMY_SUPABASE_REPOSITORY snapshot flags never open this path.
 */
export function isAcademyHostedRepositoryEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  if (!isAcademyLocalEnabled()) return false;
  if (isAcademyLocalDatabaseEnabled()) return false;
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!url || !key) return false;
    return new URL(url).host.toLowerCase() === "ruskhucrvjvuuzwlboqn.supabase.co";
  } catch {
    return false;
  }
}

/**
 * Phase 2A snapshot repository remains disabled.
 * The historical flags never open a whole-snapshot write path.
 */
export function isAcademySupabaseRepositoryEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  if (!isAcademyLocalEnabled()) return false;
  return false;
}

export function isAcademyLocalSimulationEnabled(): boolean {
  if (!isAcademyLocalEnabled()) return false;
  return process.env.ACADEMY_LOCAL_SIMULATION === "1" && isAcademyLocalDatabaseEnabled();
}
