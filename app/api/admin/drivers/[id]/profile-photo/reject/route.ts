import { getUserRole } from "@/lib/auth/roles";
import { invalidateFleetDriverStatusCache } from "@/lib/compliance/fleet-driver-status";
import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  try {
    const { hasAccess } = await getUserRole();

    if (!hasAccess) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { reason } = body;

    if (!reason || !reason.trim()) {
      return NextResponse.json(
        { error: "Rejection reason is required" },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Update profile photo status to rejected
    const { error } = await supabase
      .from("drivers")
      .update({
        profile_photo_status: "rejected",
        profile_photo_reviewed_by: user.id,
        profile_photo_reviewed_at: new Date().toISOString(),
        profile_photo_rejection_reason: reason,
      })
      .eq("id", id);

    if (error) {
      console.error("Error rejecting profile photo:", error);
      return NextResponse.json(
        { error: "Failed to reject profile photo" },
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
