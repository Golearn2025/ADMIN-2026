import { NextResponse } from "next/server";
import { requireComplianceStaff } from "@/lib/compliance/auth";

export async function GET() {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;

  const { data, error } = await staffResult.staff.supabase
    .from("admin_future_ineligible_bookings_v1")
    .select("booking_id, booking_reference, booking_leg_id, scheduled_at, driver_id, vehicle_id, eligibility")
    .eq("organization_id", staffResult.staff.organizationId)
    .order("scheduled_at", { ascending: true })
    .limit(100);

  if (error) {
    return NextResponse.json({ bookings: [], total: 0 });
  }

  const bookings = (data || []).map((row) => {
    const eligibility = (row.eligibility || {}) as { reasons?: Array<{ message?: string; severity?: string }> };
    const reasons = (eligibility.reasons || [])
      .filter((reason) => reason.severity === "block" || reason.severity === "review")
      .map((reason) => reason.message)
      .filter((message): message is string => Boolean(message));
    return {
      booking_id: row.booking_id,
      booking_reference: row.booking_reference,
      scheduled_at: row.scheduled_at,
      reasons,
    };
  });

  return NextResponse.json({ bookings, total: bookings.length });
}
