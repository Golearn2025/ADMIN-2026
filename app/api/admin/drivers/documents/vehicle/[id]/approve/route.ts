import { requireDocumentAccess } from "@/lib/auth/document-staff";
import { invalidateFleetDriverStatusCache } from "@/lib/compliance/fleet-driver-status";
import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const access = await requireDocumentAccess("vehicle", id);
    if (!access.ok) return access.response;

    const supabase = await createClient();

    // Get current user for audit logging
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Update document status with reviewer info
    const { error: updateError } = await supabase
      .from("vehicle_documents")
      .update({
        status: "approved",
        reviewed_by: access.staff.userId,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", id);

    if (updateError) {
      console.error("Update error:", updateError);
      return NextResponse.json(
        { error: "Failed to approve document" },
        { status: 500 }
      );
    }

    // Fetch updated document
    const { data: document, error } = await supabase
      .from("vehicle_documents")
      .select()
      .eq("id", id)
      .single();

    if (error) {
      console.error("Fetch error:", error);
      return NextResponse.json(
        { error: "Failed to fetch updated document" },
        { status: 500 }
      );
    }

    invalidateFleetDriverStatusCache();
    return NextResponse.json({ document });
  } catch (error) {
    console.error("API error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
