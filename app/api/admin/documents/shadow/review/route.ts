import { NextRequest, NextResponse } from "next/server";
import { requireDocumentStaff } from "@/lib/auth/document-staff";
import { buildCorrectionRecord } from "@/lib/document-intelligence/shadow/feedback";
import {
  readCorrections,
  readDecisions,
  readResults,
  writeCorrections,
  writeDecisions,
  writeReviewState,
} from "@/lib/document-intelligence/shadow/store";
import {
  CORRECTION_REASONS,
  type CorrectionReason,
  type ShadowReviewAction,
  type ShadowReviewDecision,
} from "@/lib/document-intelligence/shadow/types";
import { loadShadowWorkspace } from "@/lib/document-intelligence/shadow/workspace";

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
  "undo_last",
];

export async function POST(request: NextRequest) {
  const staff = await requireDocumentStaff();
  if (!staff.ok) return staff.response;
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Shadow review writes stay in the local workspace" }, { status: 404 });
  }

  const body = (await request.json()) as Partial<ShadowReviewDecision> & {
    fields?: Array<{ fieldKey: string; value: string | null; correctionReason?: CorrectionReason | null }>;
    documentType?: string;
    template?: string;
  };
  if (!body.documentId || !body.action || !ACTIONS.includes(body.action)) {
    return NextResponse.json({ error: "Invalid shadow review action" }, { status: 400 });
  }
  if (body.correctionReason && !CORRECTION_REASONS.includes(body.correctionReason)) {
    return NextResponse.json({ error: "Invalid correction reason" }, { status: 400 });
  }

  const [decisions, corrections, results] = await Promise.all([readDecisions(), readCorrections(), readResults()]);
  const row = results.find((item) => item.documentId === body.documentId);
  if (!row) return NextResponse.json({ error: "Shadow document not found" }, { status: 404 });

  const decidedAt = new Date().toISOString();
  const written: ShadowReviewDecision[] = [];

  if (body.action === "undo_last") {
    const next: ShadowReviewDecision = {
      documentId: body.documentId,
      fieldKey: null,
      action: "undo_last",
      value: null,
      note: body.note ?? "Controlled undo of the previous shadow decision",
      decidedAt,
      correctionReason: null,
    };
    decisions.push(next);
    written.push(next);
  } else {
    const fieldUpdates = body.fields?.length
      ? body.fields
      : [{ fieldKey: body.fieldKey ?? null, value: body.value ?? null, correctionReason: body.correctionReason ?? null }];

    for (const field of fieldUpdates) {
      const next: ShadowReviewDecision = {
        documentId: body.documentId,
        fieldKey: field.fieldKey ?? null,
        action: body.action,
        value: field.value ?? null,
        note: body.note ?? null,
        decidedAt,
        correctionReason: field.correctionReason ?? body.correctionReason ?? null,
      };
      decisions.push(next);
      written.push(next);
      if (next.action === "correct_value" || next.action === "confirm_value" || next.action === "confirm_legitimate_difference") {
        corrections.push(buildCorrectionRecord({ row, decision: next }));
      }
    }
  }

  await writeDecisions(decisions);
  await writeCorrections(corrections);
  await writeReviewState({
    lastDocumentId: body.documentId,
    lastDocumentType: row.expectedDocumentType,
    lastTemplate: row.template,
    updatedAt: decidedAt,
  });

  const workspace = await loadShadowWorkspace({
    documentType: body.documentType || row.expectedDocumentType,
    template: body.template || undefined,
    reviewStatus: "pending",
    pageSize: 10,
  });

  return NextResponse.json({
    ok: true,
    decisions: written,
    stored: "local_shadow",
    nextExceptionId: workspace.nextExceptionId,
  });
}
