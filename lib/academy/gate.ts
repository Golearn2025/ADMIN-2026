/**
 * Academy remains unfinished. Local fixtures stay isolated from production.
 * Production builds and production runtime never expose Academy routes,
 * navigation, APIs or local JSON fixture storage.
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
