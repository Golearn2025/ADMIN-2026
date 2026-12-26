import { requireComplianceStaff } from "@/lib/compliance/auth";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  const staffResult = await requireComplianceStaff();
  if (!staffResult.ok) return staffResult.response;
  const body = await request.json().catch(() => ({}));
  const bookingId = String(body.booking_id || "");
  if (!bookingId) return NextResponse.json({ error: "booking_id required" }, { status: 400 });

  const { data: booking, error: bookingError } = await staffResult.staff.supabase
    .from("admin_booking_list")
    .select("*")
    .eq("id", bookingId)
    .eq("organization_id", staffResult.staff.organizationId)
    .maybeSingle();
  if (bookingError) return NextResponse.json({ error: bookingError.message }, { status: 500 });
  if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });

  let driverLicence: string | null = null;
  let driverAuthority: string | null = null;
  let vehicleLicence: string | null = null;
  let vehicleAuthority: string | null = null;
  let vehicleMake: string | null = booking.vehicle_make_model || null;

  if (booking.assigned_driver_id) {
    const { data: pco } = await staffResult.staff.supabase
      .from("driver_documents")
      .select("licence_number, issuing_authority")
      .eq("driver_id", booking.assigned_driver_id)
      .eq("document_type", "pco_licence")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    driverLicence = pco?.licence_number || null;
    driverAuthority = pco?.issuing_authority || null;
  }

  if (booking.assigned_vehicle_id) {
    const { data: vehicle } = await staffResult.staff.supabase
      .from("vehicles")
      .select("make, license_plate")
      .eq("id", booking.assigned_vehicle_id)
      .maybeSingle();
    vehicleMake = vehicle?.make || vehicleMake;
    const { data: phv } = await staffResult.staff.supabase
      .from("vehicle_documents")
      .select("licence_number, issuing_authority")
      .eq("vehicle_id", booking.assigned_vehicle_id)
      .eq("document_type", "phv_licence")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    vehicleLicence = phv?.licence_number || null;
    vehicleAuthority = phv?.issuing_authority || null;
  }

  const payload = {
    organization_id: staffResult.staff.organizationId,
    booking_id: bookingId,
    booking_reference: booking.reference,
    accepted_by: body.accepted_by_name ? staffResult.staff.userId : null,
    accepted_by_name: body.accepted_by_name || null,
    accepted_at: body.accepted_at || null,
    dispatched_by: body.dispatched_by_name ? staffResult.staff.userId : null,
    dispatched_by_name: body.dispatched_by_name || null,
    dispatched_at: body.dispatched_at || null,
    booked_at: booking.created_at,
    journey_at: booking.start_at || booking.scheduled_at,
    customer_name: [booking.customer_first_name, booking.customer_last_name].filter(Boolean).join(" "),
    customer_phone: booking.customer_phone,
    pickup_address: booking.pickup_address,
    destination_address: booking.dropoff_address,
    fare_quoted_pence: booking.display_price_pence,
    driver_id: booking.assigned_driver_id,
    driver_full_name: booking.driver_name,
    driver_phv_licence_number: driverLicence,
    driver_licensing_authority: driverAuthority,
    vehicle_id: booking.assigned_vehicle_id,
    vehicle_registration: booking.vehicle_plate,
    vehicle_make: vehicleMake,
    vehicle_phv_licence_number: vehicleLicence,
    vehicle_licensing_authority: vehicleAuthority,
    booking_source: booking.source,
    booking_status: booking.status,
    snapshot_reason: body.snapshot_reason || "manual",
    created_by: staffResult.staff.userId,
  };

  const { data, error } = await staffResult.staff.supabase
    .from("booking_journey_snapshots")
    .upsert(payload, { onConflict: "booking_id" })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ snapshot: data });
}
