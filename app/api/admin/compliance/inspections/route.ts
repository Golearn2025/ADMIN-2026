import { requireComplianceStaff } from "@/lib/compliance/auth";
import { rangeFor, readListParams } from "@/lib/compliance/list";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const params = readListParams(new URL(request.url).searchParams);
  const { from, to } = rangeFor(params.page, params.pageSize);
  const { data, error, count } = await staffResult.staff.supabase
    .from("operator_inspections")
    .select("*", { count: "exact" })
    .eq("organization_id", staffResult.staff.organizationId)
    .order("inspection_on", { ascending: false })
    .range(from, to);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ rows: data || [], total: count || 0, page: params.page, pageSize: params.pageSize });
}

export async function POST(request: NextRequest) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const body = await request.json().catch(() => ({}));
  if (!body.inspection_on) {
    return NextResponse.json({ error: "Inspection date is required" }, { status: 400 });
  }
  const { data, error } = await staffResult.staff.supabase
    .from("operator_inspections")
    .insert({
      organization_id: staffResult.staff.organizationId,
      inspection_on: body.inspection_on,
      inspector_name: body.inspector_name || null,
      findings: body.findings || null,
      required_actions: body.required_actions || null,
      assigned_to_name: body.assigned_to_name || null,
      deadline_on: body.deadline_on || null,
      evidence: body.evidence || null,
      correspondence: body.correspondence || null,
      status: body.status || "open",
      created_by: staffResult.staff.userId,
    })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ row: data });
}
