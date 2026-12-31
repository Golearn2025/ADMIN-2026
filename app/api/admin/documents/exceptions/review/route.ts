import { NextRequest, NextResponse } from "next/server";
import { requireDocumentStaff } from "@/lib/auth/document-staff";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  applyProductionExceptionReview,
  isExceptionReviewAction,
} from "@/lib/document-intelligence/production-exception-review";
import { invalidateFleetDriverStatusCache } from "@/lib/compliance/fleet-driver-status";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const staff = await requireDocumentStaff();
  if (!staff.ok) return staff.response;
  const body = (await request.json()) as {
    documentId?: string;
    action?: string;
    fields?: Array<{ fieldKey?: string; value?: string | null }>;
    correctionReason?: string | null;
    driverId?: string;
    documentType?: string;
    queue?: string;
    reviewStatus?: string;
  };
  if (!body.documentId || !body.action || !isExceptionReviewAction(body.action)) {
    return NextResponse.json({ error: "Invalid exception review action" }, { status: 400 });
  }

  const supabase = createAdminClient();
  if (!supabase) return NextResponse.json({ error: "Supabase is not configured" }, { status: 500 });

  try {
    const result = await applyProductionExceptionReview(supabase, {
      documentId: body.documentId,
      action: body.action,
      actorId: staff.staff.userId,
      fields: body.fields,
      correctionReason: body.correctionReason,
      driverId: body.driverId,
      documentType: body.documentType,
      queue: body.queue,
      reviewStatus: body.reviewStatus,
    });
    invalidateFleetDriverStatusCache();
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Exception review failed" },
      { status: 400 }
    );
  }
}
