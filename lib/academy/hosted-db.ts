/**
 * Academy hosted persistence uses the existing Admin VL NEW project only.
 * Privileged credentials stay server-side. Other hosted projects are refused.
 */

export const ACADEMY_VL_NEW_HOST = "ruskhucrvjvuuzwlboqn.supabase.co";
export const ACADEMY_VL_NEW_PROJECT_REF = "ruskhucrvjvuuzwlboqn";

export function academyHostedProjectUrl(): string | null {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  return raw ? raw : null;
}

export function academyHostedServiceRoleConfigured(): boolean {
  return Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

export function academyHostedProjectHost(): string | null {
  const url = academyHostedProjectUrl();
  if (!url) return null;
  try {
    return new URL(url).host.toLowerCase();
  } catch {
    return null;
  }
}

export function isAcademyVlNewHostConfigured(): boolean {
  return academyHostedProjectHost() === ACADEMY_VL_NEW_HOST && academyHostedServiceRoleConfigured();
}

export function assertAcademyVlNewHost(): void {
  const host = academyHostedProjectHost();
  if (host !== ACADEMY_VL_NEW_HOST) {
    throw new Error("Academy hosted persistence is limited to the authorised VL NEW project.");
  }
  if (!academyHostedServiceRoleConfigured()) {
    throw new Error("Academy hosted persistence requires the existing server-side service role.");
  }
}
