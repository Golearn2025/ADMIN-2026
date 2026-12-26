import { requireComplianceStaff } from "@/lib/compliance/auth";
import { OPERATOR_CHECKLIST } from "@/lib/compliance/company";
import { NextRequest, NextResponse } from "next/server";

export async function GET() {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const { data, error } = await staffResult.staff.supabase
    .from("operator_compliance_items")
    .select("*")
    .eq("organization_id", staffResult.staff.organizationId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const byKey = new Map((data || []).map((row: { item_key: string }) => [row.item_key, row]));
  const rows = OPERATOR_CHECKLIST.map((item) => ({
    item_key: item.key,
    title: item.title,
    status: "not_checked",
    evidence_note: null,
    ...(byKey.get(item.key) || {}),
  }));
  return NextResponse.json({ rows });
}

export async function PATCH(request: NextRequest) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const body = await request.json().catch(() => ({}));
  if (!body.item_key || !body.title) {
    return NextResponse.json({ error: "item_key and title are required" }, { status: 400 });
  }
  const { error } = await staffResult.staff.supabase.from("operator_compliance_items").upsert(
    {
      organization_id: staffResult.staff.organizationId,
      item_key: body.item_key,
      title: body.title,
      status: body.status || "not_checked",
      evidence_note: body.evidence_note || null,
      evidence_url: body.evidence_url || null,
      checked_at: new Date().toISOString(),
      checked_by: staffResult.staff.userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "organization_id,item_key" }
  );
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
