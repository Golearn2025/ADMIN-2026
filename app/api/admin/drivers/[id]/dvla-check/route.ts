import { invalidateFleetDriverStatusCache } from "@/lib/compliance/fleet-driver-status";
import { requireDriverDocumentScope } from "@/lib/auth/document-staff";
import {
  getDriverCompliancePayload,
  recordDvlaCheckResult,
  storeDvlaCheckCode,
} from "@/lib/document-intelligence/service";
import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const scope = await requireDriverDocumentScope(id);
    if (!scope.ok) return scope.response;
    const supabase = await createClient();
    const payload = await getDriverCompliancePayload(supabase, id);
    invalidateFleetDriverStatusCache();
    return NextResponse.json({ checks: payload.dvlaChecks });
  } catch (error) {
    console.error("DVLA check GET error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const scope = await requireDriverDocumentScope(id);
    if (!scope.ok) return scope.response;

    const body = await request.json();
    const supabase = await createClient();

    if (body.action === "record_result") {
      const check = await recordDvlaCheckResult(supabase, {
        driverId: id,
        checkId: String(body.checkId || ""),
        verificationResult: body.verificationResult,
        verificationDate: body.verificationDate,
        notes: body.notes,
      });
      invalidateFleetDriverStatusCache();
      return NextResponse.json({ check });
    }

    const check = await storeDvlaCheckCode(supabase, {
      driverId: id,
      actorId: scope.staff.userId,
      documentId: typeof body.documentId === "string" ? body.documentId : null,
      checkCode: body.checkCode,
    });
    invalidateFleetDriverStatusCache();
    return NextResponse.json({ check });
  } catch (error) {
    console.error("DVLA check POST error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 400 }
    );
  }
}
