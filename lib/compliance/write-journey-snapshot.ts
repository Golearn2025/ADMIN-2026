type QueryClient = {
  from: (table: string) => any;
};

export async function writeBookingJourneySnapshot(
  client: QueryClient,
  input: {
    bookingId: string;
    organizationId: string;
    reason: string;
    actorUserId?: string | null;
    actorName?: string | null;
  }
) {
  const { data: booking } = await client
    .from("admin_booking_list")
    .select("*")
    .eq("id", input.bookingId)
    .maybeSingle();
  if (!booking) return { ok: false as const, error: "Booking not found" };

  let driverLicence: string | null = null;
  let driverAuthority: string | null = null;
  if (booking.assigned_driver_id) {
    const { data: pco } = await client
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

  let vehicleMake: string | null = booking.vehicle_make_model || null;
  let vehicleLicence: string | null = null;
  let vehicleAuthority: string | null = null;
  if (booking.assigned_vehicle_id) {
    const { data: vehicle } = await client
      .from("vehicles")
      .select("make, license_plate")
      .eq("id", booking.assigned_vehicle_id)
      .maybeSingle();
    vehicleMake = vehicle?.make || vehicleMake;
    const { data: phv } = await client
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
    organization_id: booking.organization_id || input.organizationId,
    booking_id: booking.id,
    booking_reference: booking.reference || null,
    dispatched_by: input.actorUserId || null,
    dispatched_by_name: input.actorName || null,
    dispatched_at: new Date().toISOString(),
    booked_at: booking.created_at || null,
    journey_at: booking.start_at || booking.scheduled_at || null,
    customer_name: [booking.customer_first_name, booking.customer_last_name].filter(Boolean).join(" ") || null,
    customer_phone: booking.customer_phone || null,
    pickup_address: booking.pickup_address || null,
    destination_address: booking.dropoff_address || null,
    fare_quoted_pence: booking.display_price_pence ?? null,
    driver_id: booking.assigned_driver_id || null,
    driver_full_name: booking.driver_name || null,
    driver_phv_licence_number: driverLicence,
    driver_licensing_authority: driverAuthority,
    vehicle_id: booking.assigned_vehicle_id || null,
    vehicle_registration: booking.vehicle_plate || null,
    vehicle_make: vehicleMake,
    vehicle_phv_licence_number: vehicleLicence,
    vehicle_licensing_authority: vehicleAuthority,
    booking_source: booking.source || null,
    booking_status: booking.status || null,
    snapshot_reason: input.reason,
    created_by: input.actorUserId || null,
  };

  const { error } = await client
    .from("booking_journey_snapshots")
    .upsert(payload, { onConflict: "booking_id" });
  if (error) return { ok: false as const, error: error.message };
  return { ok: true as const };
}
