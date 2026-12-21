import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, sessionCookieOptions } from "@/lib/chauffeur-profile/cookies";
import { consumeRateLimit } from "@/lib/chauffeur-profile/rate-limit";
import { getClientIp, getSessionToken } from "@/lib/chauffeur-profile/request";
import { submitQuestionnaire } from "@/lib/chauffeur-profile/service";

export async function POST(request: NextRequest) {
  const ipLimit = consumeRateLimit(`submit:ip:${getClientIp(request)}`, 12);
  if (!ipLimit.allowed) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }

  let body: {
    answers?: Record<string, unknown>;
    completionPct?: number;
    idempotencyKey?: string;
  } = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const result = await submitQuestionnaire(
    getSessionToken(request),
    body.answers && typeof body.answers === "object" ? body.answers : {},
    typeof body.idempotencyKey === "string" && body.idempotencyKey
      ? body.idempotencyKey
      : crypto.randomUUID(),
    typeof body.completionPct === "number" ? body.completionPct : 0
  );

  if (!result.ok) {
    const status =
      result.reason === "submitted" || result.reason === "incomplete" ? 409 : 401;
    return NextResponse.json(
      {
        ok: false,
        reason: result.reason === "expired" ? "expired" : result.reason,
        errors: "errors" in result ? result.errors : undefined,
      },
      { status }
    );
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(0), maxAge: 0 });
  return response;
}
