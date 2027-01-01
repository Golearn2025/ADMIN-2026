/**
 * Academy remains unfinished. Local fixtures stay isolated from production.
 * Production builds and production runtime never expose Academy routes,
 * navigation, APIs or local JSON fixture storage.
 * Database persistence is an explicit local-only flag and never uses hosted Supabase.
 */

export function isAcademyLocalEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  if (process.env.ACADEMY_LOCAL_DEV === "0") return false;
  if (process.env.NODE_ENV === "development") return true;
  return process.env.ACADEMY_LOCAL_DEV === "1";
}

export function shouldPersistAcademyFixtures(): boolean {
  return isAcademyLocalEnabled() && process.env.NODE_ENV !== "production";
}

export function isAcademyLocalDatabaseEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  if (!isAcademyLocalEnabled()) return false;
  return process.env.ACADEMY_LOCAL_DATABASE === "1";
}

/**
 * Phase 2A snapshot repository remains disabled.
 * Local Phase 2B persistence uses ACADEMY_LOCAL_DATABASE and ACADEMY_DATABASE_URL.
 * The historical flags never open the shared Admin Supabase client.
 */
export function isAcademySupabaseRepositoryEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  if (!isAcademyLocalEnabled()) return false;
  return false;
}

export function isAcademyLocalSimulationEnabled(): boolean {
  if (!isAcademyLocalEnabled()) return false;
  return process.env.ACADEMY_LOCAL_SIMULATION === "1";
}
