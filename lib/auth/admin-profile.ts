export const ADMIN_PROFILE_BUCKET = "profile-images";

export function displayNameFromUser(user: {
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}): string {
  const meta = user.user_metadata || {};
  const candidates = [
    meta.full_name,
    meta.name,
    meta.display_name,
    [meta.first_name, meta.last_name].filter(Boolean).join(" ").trim(),
  ];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
  }
  const email = user.email || "";
  return email.includes("@") ? email.split("@")[0]! : email || "Admin";
}

export function profilePhotoFromUser(user: {
  user_metadata?: Record<string, unknown> | null;
}): string | null {
  const meta = user.user_metadata || {};
  const candidates = [meta.profile_photo_url, meta.avatar_url, meta.picture];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
  }
  return null;
}

export function adminProfileObjectPath(userId: string, extension: string) {
  const safeExt = extension.replace(/[^a-z0-9]/gi, "").toLowerCase() || "jpg";
  return `admin/${userId}.${safeExt}`;
}
