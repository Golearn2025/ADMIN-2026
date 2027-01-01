import { NextRequest, NextResponse } from "next/server";
import { requireDriverDocumentScope } from "@/lib/auth/document-staff";
import { invalidateFleetDriverStatusCache } from "@/lib/compliance/fleet-driver-status";
import { decideClassification, listDocumentHistory } from "@/lib/document-intelligence/classification-actions";
import type { ClassificationAction } from "@/lib/document-intelligence/classification-review";
import { getDriverCompliancePayload } from "@/lib/document-intelligence/service";
import { createClient } from "@/lib/supabase/server";

const ACTIONS: ClassificationAction[] = ["confirm", "correct", "move", "request_replacement"];
const fail = (error: unknown) => NextResponse.json({ error: error instanceof Error ? error.message : "Request failed" }, { status: 400 });

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const scope = await requireDriverDocumentScope(id);
    if (!scope.ok) return scope.response;
    const documentId = request.nextUrl.searchParams.get("documentId");
    if (!documentId) return NextResponse.json({ history: [] });
    return NextResponse.json({ history: await listDocumentHistory(await createClient(), id, documentId) });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const scope = await requireDriverDocumentScope(id);
    if (!scope.ok) return scope.response;
    const body = await request.json();
    if (!ACTIONS.includes(body.action) || !["driver_document", "vehicle_document"].includes(body.entityType) || typeof body.documentId !== "string") {
      return NextResponse.json({ error: "Invalid review action" }, { status: 400 });
    }
    if (body.checkedOriginal !== true) return NextResponse.json({ error: "Check the original document first" }, { status: 400 });
    const supabase = await createClient();
    const target = await decideClassification(supabase, {
      driverId: id,
      actorId: scope.staff.userId,
      entityType: body.entityType,
      documentId: body.documentId,
      action: body.action,
      type: typeof body.type === "string" ? body.type : null,
      vehicleId: typeof body.vehicleId === "string" ? body.vehicleId : null,
      note: typeof body.note === "string" ? body.note : null,
    });
    invalidateFleetDriverStatusCache();
    return NextResponse.json({ target, payload: await getDriverCompliancePayload(supabase, id, { withReview: true }) });
  } catch (error) {
    return fail(error);
  }
}
