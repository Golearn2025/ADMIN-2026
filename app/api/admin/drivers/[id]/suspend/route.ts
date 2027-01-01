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
    const body = await request.json();
    const { reason } = body;

    if (!reason || typeof reason !== "string" || !reason.trim()) {
      return NextResponse.json(
        { error: "Reason is required" },
        { status: 400 }
      );
    }

    const supabase = await createClient();

    console.log("🔴 SUSPEND API - Starting update for driver:", id);
    console.log("🔴 SUSPEND API - Reason:", reason.trim());

    // Suspend driver
    const { data, error: updateError } = await supabase
      .from("drivers")
      .update({
        status: "suspended",
        is_active: false,
        status_reason: reason.trim(),
        status_changed_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select();

    console.log("🔴 SUSPEND API - Update result:", { data, error: updateError });

    if (updateError) {
      console.error("🔴 SUSPEND API - Update error:", updateError);
      return NextResponse.json(
        { error: "Failed to suspend driver" },
        { status: 500 }
      );
    }

    console.log("🔴 SUSPEND API - Success! Updated rows:", data?.length || 0);
    invalidateFleetDriverStatusCache();
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
