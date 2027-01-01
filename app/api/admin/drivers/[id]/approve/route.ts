import { invalidateFleetDriverStatusCache } from "@/lib/compliance/fleet-driver-status";
import { getUserRole } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { hasAccess } = await getUserRole();

    if (!hasAccess) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const supabase = await createClient();

    const { loadDriverFleetStatus } = await import("@/lib/compliance/fleet-driver-status");
    const fleet = await loadDriverFleetStatus(id);
    if (!fleet) {
      return NextResponse.json(
        { error: "Failed to check compliance status" },
        { status: 500 }
      );
    }

    if (fleet.complianceStatus === "Non-Compliant") {
      return NextResponse.json(
        {
          error: "Cannot approve driver",
          message: `Legal Compliance is '${fleet.complianceStatus}'. Account approval requires current legal documents.`,
        },
        { status: 400 }
      );
    }

    // Approve driver
    const { error: updateError } = await supabase
      .from("drivers")
      .update({
        status: "approved",
        is_active: true,
        is_approved: true,
        status_changed_at: new Date().toISOString(),
        status_reason: null,
      })
      .eq("id", id);

    if (updateError) {
      console.error("Update error:", updateError);
      return NextResponse.json(
        { error: "Failed to approve driver" },
        { status: 500 }
      );
    }

    invalidateFleetDriverStatusCache();

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
