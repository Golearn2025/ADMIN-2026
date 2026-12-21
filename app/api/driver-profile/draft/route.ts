import { NextRequest, NextResponse } from "next/server";
import { consumeRateLimit } from "@/lib/chauffeur-profile/rate-limit";
import { getClientIp, getSessionToken } from "@/lib/chauffeur-profile/request";
import { saveDraft } from "@/lib/chauffeur-profile/service";

export async function PUT(request: NextRequest) {
  // Autosave can fire often while typing. Allow a high burst in a short window.
  const ipLimit = consumeRateLimit(`draft:ip:${getClientIp(request)}`, 240, 60 * 1000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { ok: false, reason: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSec) } }
    );
  }

  let body: { answers?: Record<string, unknown>; completionPct?: number; revision?: number } = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const result = await saveDraft(
    getSessionToken(request),
    body.answers && typeof body.answers === "object" ? body.answers : {},
    typeof body.completionPct === "number" ? body.completionPct : 0,
    typeof body.revision === "number" ? body.revision : undefined
  );

  if (!result.ok) {
    const status = result.reason === "stale" ? 409 : 401;
    return NextResponse.json(
      { ok: false, reason: result.reason === "expired" ? "expired" : result.reason },
      { status }
    );
  }

  return NextResponse.json({
    ok: true,
    revision: result.revision,
    completionPct: result.completionPct,
  });
}
