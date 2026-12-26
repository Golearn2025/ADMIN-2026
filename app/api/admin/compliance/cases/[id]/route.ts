import { requireComplianceStaff } from "@/lib/compliance/auth";
import { updateCase } from "@/lib/compliance/cases";
import { NextRequest, NextResponse } from "next/server";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const { id } = await context.params;

  const { data, error } = await staffResult.staff.supabase
    .from("admin_ops_cases_v1")
    .select("*")
    .eq("id", id)
    .eq("organization_id", staffResult.staff.organizationId)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Case not found" }, { status: 404 });

  const events = await staffResult.staff.supabase
    .from("ops_case_events")
    .select("*")
    .eq("case_id", id)
    .eq("organization_id", staffResult.staff.organizationId)
    .order("created_at", { ascending: true });

  return NextResponse.json({ case: data, events: events.data || [] });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const { id } = await context.params;
  try {
    const body = await request.json().catch(() => ({}));
    const updated = await updateCase(staffResult.staff, id, body);
    return NextResponse.json({ case: updated });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not update case" },
      { status: 400 }
    );
  }
}
