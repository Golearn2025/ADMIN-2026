/**
 * Disposable local PostgreSQL URL guard for Academy tests only.
 * Normal development persistence uses the hosted VL NEW command repository.
 * Hosted database URLs remain blocked on this local path.
 */

const BLOCKED_HOST_MARKERS = [
  "supabase.co",
  "supabase.com",
  "vlnew",
  "ruskhucrvjvuuzwlboqn",
  "amazonaws.com",
  "render.com",
  "neon.tech",
];

export type AcademyLocalDatabaseConfig = {
  url: string;
  host: string;
  port: string;
  database: string;
};

export function academyDatabaseUrlFromEnv(): string | null {
  const raw = process.env.ACADEMY_DATABASE_URL?.trim();
  return raw ? raw : null;
}

function hostIsLocal(host: string): boolean {
  const normalised = host.replace(/^\[|\]$/g, "").toLowerCase();
  return (
    normalised === "127.0.0.1" ||
    normalised === "localhost" ||
    normalised === "::1" ||
    normalised.startsWith("/tmp/") ||
    normalised.startsWith("/private/tmp/")
  );
}

export function assertSafeAcademyDatabaseUrl(url: string): AcademyLocalDatabaseConfig {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Academy local database URL is invalid.");
  }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error("Academy local database URL must use postgresql.");
  }
  const host = parsed.hostname || parsed.host;
  const combined = `${url} ${host}`.toLowerCase();
  if (BLOCKED_HOST_MARKERS.some((marker) => combined.includes(marker))) {
    throw new Error("Academy local persistence refuses hosted, production, and VL NEW databases.");
  }
  if (!hostIsLocal(host) && !host.startsWith("/")) {
    throw new Error("Academy local persistence accepts only a disposable localhost database.");
  }
  const database = parsed.pathname.replace(/^\//, "");
  if (!database) {
    throw new Error("Academy local database URL must name a database.");
  }
  return {
    url,
    host,
    port: parsed.port || "5432",
    database,
  };
}

export function getSafeAcademyLocalDatabaseConfig(): AcademyLocalDatabaseConfig {
  const url = academyDatabaseUrlFromEnv();
  if (!url) {
    throw new Error("Academy local persistence requires ACADEMY_DATABASE_URL.");
  }
  return assertSafeAcademyDatabaseUrl(url);
}
