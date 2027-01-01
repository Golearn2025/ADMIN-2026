/**
 * Academy remains unfinished. Local fixtures stay isolated from production.
 * Production builds and production runtime never expose Academy routes,
 * navigation, APIs or local JSON fixture storage.
 * The future Supabase repository stays disabled until migration approval.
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

export function isAcademySupabaseRepositoryEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  if (!isAcademyLocalEnabled()) return false;
  return process.env.ACADEMY_SUPABASE_REPOSITORY === "1" && process.env.ACADEMY_MIGRATION_APPROVED === "1";
}
