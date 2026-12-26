import { requireComplianceStaff } from "@/lib/compliance/auth";
import { NextResponse } from "next/server";

export async function GET() {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const { staff } = staffResult;

  const [overview, capacity] = await Promise.all([
    staff.supabase
      .from("admin_compliance_overview_v1")
      .select("*")
      .eq("organization_id", staff.organizationId)
      .maybeSingle(),
    staff.supabase
      .from("admin_fleet_capacity_v1")
      .select("*")
      .eq("organization_id", staff.organizationId)
      .maybeSingle(),
  ]);

  if (overview.error) {
    return NextResponse.json({ error: overview.error.message }, { status: 500 });
  }

  return NextResponse.json({
    overview: overview.data,
    capacity: capacity.data,
    generatedAt: new Date().toISOString(),
  });
}
