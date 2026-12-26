import { requireComplianceStaff } from "@/lib/compliance/auth";
import { rangeFor, readListParams, sanitizeSearch } from "@/lib/compliance/list";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const params = readListParams(new URL(request.url).searchParams);
  const { from, to } = rangeFor(params.page, params.pageSize);
  let query = staffResult.staff.supabase
    .from("compliance_subcontractors")
    .select("*", { count: "exact" })
    .eq("organization_id", staffResult.staff.organizationId)
    .order("company_name", { ascending: true })
    .range(from, to);
  const q = sanitizeSearch(params.q);
  if (q) query = query.or(`company_name.ilike.%${q}%,operator_licence_number.ilike.%${q}%`);
  const { data, error, count } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const bookings = await staffResult.staff.supabase
    .from("compliance_subcontracted_bookings")
    .select("*")
    .eq("organization_id", staffResult.staff.organizationId)
    .order("subcontracted_at", { ascending: false })
    .limit(100);

  return NextResponse.json({
    rows: data || [],
    bookings: bookings.data || [],
    total: count || 0,
    page: params.page,
    pageSize: params.pageSize,
  });
}

export async function POST(request: NextRequest) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const body = await request.json().catch(() => ({}));
  if (body.kind === "booking") {
    const { data, error } = await staffResult.staff.supabase
      .from("compliance_subcontracted_bookings")
      .insert({
        organization_id: staffResult.staff.organizationId,
        booking_id: body.booking_id || null,
        booking_reference: body.booking_reference || null,
        subcontractor_id: body.subcontractor_id || null,
        direction: body.direction === "in" ? "in" : "out",
        subcontracted_by: staffResult.staff.userId,
        subcontracted_by_name: staffResult.staff.userName,
        responsible_company: body.responsible_company || null,
        fulfilling_driver_name: body.fulfilling_driver_name || null,
        fulfilling_vehicle_registration: body.fulfilling_vehicle_registration || null,
        notes: body.notes || null,
      })
      .select("*")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ row: data });
  }

  if (!body.company_name) {
    return NextResponse.json({ error: "Company name is required" }, { status: 400 });
  }
  const { data, error } = await staffResult.staff.supabase
    .from("compliance_subcontractors")
    .insert({
      organization_id: staffResult.staff.organizationId,
      company_name: body.company_name,
      operator_licence_number: body.operator_licence_number || null,
      issuing_authority: body.issuing_authority || null,
      licence_expiry: body.licence_expiry || null,
      operating_address: body.operating_address || null,
      created_by: staffResult.staff.userId,
    })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ row: data });
}
