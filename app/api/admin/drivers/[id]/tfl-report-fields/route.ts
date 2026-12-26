import { requireDriverDocumentScope } from "@/lib/auth/document-staff";
import { getDriverCompliancePayload } from "@/lib/document-intelligence/service";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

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
    return NextResponse.json({
      drivers: payload.tflWeeklyDrivers,
      vehicles: payload.tflWeeklyVehicles,
    });
  } catch (error) {
    console.error("TfL report fields GET error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    );
  }
}
