export const SESSION_COOKIE = "vl_profile_session";

export function sessionCookieOptions(maxAgeSec = 2 * 60 * 60) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSec,
  };
}
