/**
 * Academy Phase 1B is unfinished. It stays disabled outside local development.
 * Production builds never expose Academy routes or navigation.
 */

export function isAcademyLocalEnabled(): boolean {
  if (process.env.ACADEMY_LOCAL_DEV === "0") return false;
  if (process.env.NODE_ENV === "development") return true;
  return process.env.ACADEMY_LOCAL_DEV === "1";
}
