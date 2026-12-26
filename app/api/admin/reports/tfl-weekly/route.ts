import { requireDocumentStaff } from "@/lib/auth/document-staff";
import { getOrgTflWeeklyReport } from "@/lib/document-intelligence/service";
import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const staffResult = await requireDocumentStaff();
    if (!staffResult.ok) return staffResult.response;

    const organizationId = staffResult.staff.currentOrgId;
    if (!organizationId) {
      return NextResponse.json(
        { error: "No organization context found" },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const report = await getOrgTflWeeklyReport(supabase, organizationId);
    return NextResponse.json(report);
  } catch (error) {
    console.error("TfL weekly report error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Internal server error" },
      { status: 500 }
    );
  }
}
