import { NextRequest, NextResponse } from "next/server";
import { requireDocumentStaff } from "@/lib/auth/document-staff";
import { readDecisions, writeDecisions } from "@/lib/document-intelligence/shadow/store";
import type { ShadowReviewAction, ShadowReviewDecision } from "@/lib/document-intelligence/shadow/types";

export const runtime = "nodejs";

const ACTIONS: ShadowReviewAction[] = [
  "confirm_value",
  "correct_value",
  "confirm_legitimate_difference",
  "request_replacement",
  "request_missing_page",
  "request_supporting_document",
  "mark_official_verification",
  "rescan",
  "save_and_next",
];

export async function POST(request: NextRequest) {
  const staff = await requireDocumentStaff();
  if (!staff.ok) return staff.response;
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Shadow review writes stay in the local workspace" }, { status: 404 });
  }

  const body = (await request.json()) as Partial<ShadowReviewDecision>;
  if (!body.documentId || !body.action || !ACTIONS.includes(body.action)) {
    return NextResponse.json({ error: "Invalid shadow review action" }, { status: 400 });
  }

  const decisions = await readDecisions();
  const next: ShadowReviewDecision = {
    documentId: body.documentId,
    fieldKey: body.fieldKey ?? null,
    action: body.action,
    value: body.value ?? null,
    note: body.note ?? null,
    decidedAt: new Date().toISOString(),
  };
  decisions.push(next);
  await writeDecisions(decisions);
  return NextResponse.json({ ok: true, decision: next, stored: "local_shadow" });
}
