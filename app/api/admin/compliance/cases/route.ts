import { requireComplianceStaff } from "@/lib/compliance/auth";
import { createCase } from "@/lib/compliance/cases";
import { rangeFor, readListParams, sanitizeSearch } from "@/lib/compliance/list";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const { searchParams } = new URL(request.url);
  const params = readListParams(searchParams);
  const kinds = (searchParams.get("kinds") || "").split(",").filter(Boolean);
  const status = searchParams.get("status") || "all";
  const { from, to } = rangeFor(params.page, params.pageSize);

  let query = staffResult.staff.supabase
    .from("admin_ops_cases_v1")
    .select("*", { count: "exact" })
    .eq("organization_id", staffResult.staff.organizationId)
    .order("created_at", { ascending: false })
    .range(from, to);

  if (kinds.length) query = query.in("case_kind", kinds);
  if (status !== "all") query = query.eq("status", status);
  const q = sanitizeSearch(params.q);
  if (q) {
    query = query.or(
      `reference.ilike.%${q}%,complainant_name.ilike.%${q}%,complainant_phone.ilike.%${q}%,details.ilike.%${q}%,booking_reference.ilike.%${q}%`
    );
  }

  const { data, error, count } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({
    rows: data || [],
    total: count || 0,
    page: params.page,
    pageSize: params.pageSize,
  });
}

export async function POST(request: NextRequest) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  try {
    const body = await request.json().catch(() => ({}));
    const created = await createCase(staffResult.staff, body);
    return NextResponse.json({ case: created });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not create case" },
      { status: 400 }
    );
  }
}
