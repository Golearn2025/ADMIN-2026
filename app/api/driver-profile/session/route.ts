import { NextRequest, NextResponse } from "next/server";
import { getSessionToken } from "@/lib/chauffeur-profile/request";
import { loadDraft, resolveSession } from "@/lib/chauffeur-profile/service";

export async function GET(request: NextRequest) {
  const token = getSessionToken(request);
  const resolved = await resolveSession(token);
  if (!resolved.ok) {
    return NextResponse.json(
      { active: false, reason: resolved.reason === "expired" ? "expired" : "invalid" },
      { status: 401 }
    );
  }

  const draft = await loadDraft(token);
  return NextResponse.json({
    active: true,
    answers: draft.ok ? draft.answers : {},
    completionPct: draft.ok ? draft.completionPct : 0,
  });
}
