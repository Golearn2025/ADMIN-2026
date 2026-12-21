import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/chauffeur-profile/cookies";
import { normaliseEmail } from "@/lib/chauffeur-profile/email";
import { consumeRateLimit } from "@/lib/chauffeur-profile/rate-limit";
import { getClientIp } from "@/lib/chauffeur-profile/request";
import { startQuestionnaire } from "@/lib/chauffeur-profile/service";
import { getProfileStore } from "@/lib/chauffeur-profile/store";
import { GENERIC_UNAVAILABLE } from "@/lib/chauffeur-profile/types";

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const ipLimit = consumeRateLimit(`start:ip:${ip}`);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { available: false, message: GENERIC_UNAVAILABLE },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSec) } }
    );
  }

  let body: { email?: string; companyWebsite?: string } = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ available: false, message: GENERIC_UNAVAILABLE }, { status: 400 });
  }

  const email = normaliseEmail(body.email);
  const emailLimit = consumeRateLimit(`start:email:${email || "empty"}`, 6);
  if (!emailLimit.allowed) {
    return NextResponse.json(
      { available: false, message: GENERIC_UNAVAILABLE },
      { status: 429, headers: { "Retry-After": String(emailLimit.retryAfterSec) } }
    );
  }

  const store = getProfileStore();
  if (!(await store.schemaReady())) {
    return NextResponse.json({ available: false, message: GENERIC_UNAVAILABLE });
  }

  const result = await startQuestionnaire({
    email,
    ip,
    honeypot: body.companyWebsite,
  });

  if (!result.available || !result.token) {
    return NextResponse.json({ available: false, message: GENERIC_UNAVAILABLE });
  }

  const response = NextResponse.json({ available: true });
  response.cookies.set(SESSION_COOKIE, result.token, sessionCookieOptions());
  return response;
}
