import { requireComplianceStaff } from "@/lib/compliance/auth";
import { runReport } from "@/lib/compliance/reports/query";
import { rangeFor, readListParams } from "@/lib/compliance/list";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const params = readListParams(new URL(request.url).searchParams);
  const { from, to } = rangeFor(params.page, params.pageSize);
  const { data, error, count } = await staffResult.staff.supabase
    .from("admin_report_history_v1")
    .select("*", { count: "exact" })
    .eq("organization_id", staffResult.staff.organizationId)
    .order("generated_at", { ascending: false })
    .range(from, to);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ rows: data || [], total: count || 0, page: params.page, pageSize: params.pageSize });
}

export async function POST(request: NextRequest) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const body = await request.json().catch(() => ({}));
  try {
    const result = await runReport(staffResult.staff, {
      reportId: String(body.reportId || ""),
      page: 1,
      pageSize: 100,
      q: body.q || "",
      preset: body.preset,
      from: body.from,
      to: body.to,
    });
    const { data, error } = await staffResult.staff.supabase
      .from("report_versions")
      .insert({
        organization_id: staffResult.staff.organizationId,
        report_type: body.reportId,
        period_from: result.period.from,
        period_to: result.period.to,
        filters: { q: body.q || "", preset: body.preset || "all" },
        status: "draft",
        record_count: result.total,
        validation_errors: result.rows
          .filter((row) => row.missing === "Yes")
          .map((row) => row),
        payload: result,
        generated_by: staffResult.staff.userId,
        generated_by_name: staffResult.staff.userName,
      })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ version: data });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not save report" },
      { status: 400 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const body = await request.json().catch(() => ({}));
  if (!body.id || !body.action) {
    return NextResponse.json({ error: "id and action are required" }, { status: 400 });
  }
  const patch: Record<string, unknown> = {};
  if (body.action === "approve") {
    patch.status = "approved";
    patch.approved_by = staffResult.staff.userId;
    patch.approved_by_name = staffResult.staff.userName;
    patch.approved_at = new Date().toISOString();
  } else if (body.action === "submit") {
    patch.status = "submitted";
    patch.submitted_by = staffResult.staff.userId;
    patch.submitted_by_name = staffResult.staff.userName;
    patch.submitted_at = new Date().toISOString();
    patch.submission_confirmation = body.submission_confirmation || null;
  } else {
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  }
  const { data, error } = await staffResult.staff.supabase
    .from("report_versions")
    .update(patch)
    .eq("id", body.id)
    .eq("organization_id", staffResult.staff.organizationId)
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ version: data });
}
