-- Local-only until production review.
-- Snapshot future assignments and block trip start when the driver is no longer eligible.
-- Ongoing journeys already EN_ROUTE or later are not interrupted.

CREATE OR REPLACE FUNCTION public.capture_booking_journey_snapshot(
  p_booking_id uuid,
  p_reason text DEFAULT 'assignment'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  booking_row admin_booking_list%ROWTYPE;
  driver_licence text;
  driver_authority text;
  vehicle_make text;
  vehicle_licence text;
  vehicle_authority text;
BEGIN
  SELECT * INTO booking_row FROM admin_booking_list WHERE id = p_booking_id;
  IF booking_row.id IS NULL THEN
    RETURN;
  END IF;

  IF booking_row.assigned_driver_id IS NOT NULL THEN
    SELECT licence_number, issuing_authority
      INTO driver_licence, driver_authority
    FROM driver_documents
    WHERE driver_id = booking_row.assigned_driver_id
      AND document_type = 'pco_licence'
    ORDER BY created_at DESC
    LIMIT 1;
  END IF;

  vehicle_make := booking_row.vehicle_make_model;
  IF booking_row.assigned_vehicle_id IS NOT NULL THEN
    SELECT make INTO vehicle_make
    FROM vehicles
    WHERE id = booking_row.assigned_vehicle_id;

    SELECT licence_number, issuing_authority
      INTO vehicle_licence, vehicle_authority
    FROM vehicle_documents
    WHERE vehicle_id = booking_row.assigned_vehicle_id
      AND document_type = 'phv_licence'
    ORDER BY created_at DESC
    LIMIT 1;
  END IF;

  INSERT INTO booking_journey_snapshots (
    organization_id,
    booking_id,
    booking_reference,
    dispatched_at,
    booked_at,
    journey_at,
    customer_name,
    customer_phone,
    pickup_address,
    destination_address,
    fare_quoted_pence,
    driver_id,
    driver_full_name,
    driver_phv_licence_number,
    driver_licensing_authority,
    vehicle_id,
    vehicle_registration,
    vehicle_make,
    vehicle_phv_licence_number,
    vehicle_licensing_authority,
    booking_source,
    booking_status,
    snapshot_reason
  ) VALUES (
    booking_row.organization_id,
    booking_row.id,
    booking_row.reference,
    now(),
    booking_row.created_at,
    COALESCE(booking_row.start_at, booking_row.scheduled_at),
    NULLIF(trim(both FROM concat_ws(' ', booking_row.customer_first_name, booking_row.customer_last_name)), ''),
    booking_row.customer_phone,
    booking_row.pickup_address,
    booking_row.dropoff_address,
    booking_row.display_price_pence,
    booking_row.assigned_driver_id,
    booking_row.driver_name,
    driver_licence,
    driver_authority,
    booking_row.assigned_vehicle_id,
    booking_row.vehicle_plate,
    vehicle_make,
    vehicle_licence,
    vehicle_authority,
    booking_row.source,
    booking_row.status::text,
    COALESCE(NULLIF(p_reason, ''), 'assignment')
  )
  ON CONFLICT (booking_id) DO UPDATE SET
    dispatched_at = EXCLUDED.dispatched_at,
    journey_at = EXCLUDED.journey_at,
    driver_id = EXCLUDED.driver_id,
    driver_full_name = EXCLUDED.driver_full_name,
    driver_phv_licence_number = EXCLUDED.driver_phv_licence_number,
    driver_licensing_authority = EXCLUDED.driver_licensing_authority,
    vehicle_id = EXCLUDED.vehicle_id,
    vehicle_registration = EXCLUDED.vehicle_registration,
    vehicle_make = EXCLUDED.vehicle_make,
    vehicle_phv_licence_number = EXCLUDED.vehicle_phv_licence_number,
    vehicle_licensing_authority = EXCLUDED.vehicle_licensing_authority,
    booking_status = EXCLUDED.booking_status,
    snapshot_reason = EXCLUDED.snapshot_reason;
END;
$$;

REVOKE ALL ON FUNCTION public.capture_booking_journey_snapshot(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.capture_booking_journey_snapshot(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.trg_capture_booking_journey_snapshot()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.assigned_driver_id IS NOT NULL
     AND (TG_OP = 'INSERT' OR OLD.assigned_driver_id IS DISTINCT FROM NEW.assigned_driver_id) THEN
    PERFORM public.capture_booking_journey_snapshot(NEW.booking_id, 'assignment');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_capture_booking_journey_snapshot ON public.booking_legs;
CREATE TRIGGER trg_capture_booking_journey_snapshot
AFTER INSERT OR UPDATE OF assigned_driver_id
ON public.booking_legs
FOR EACH ROW
EXECUTE FUNCTION public.trg_capture_booking_journey_snapshot();

CREATE OR REPLACE FUNCTION public.driver_update_job_status(p_leg_id uuid, p_status text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  job_data JSONB;
  driver_id UUID;
  current_status text;
  assigned_vehicle uuid;
  eligibility jsonb;
  valid_statuses TEXT[] := ARRAY['EN_ROUTE', 'ARRIVED', 'STARTED', 'ONBOARD', 'IN_PROGRESS', 'COMPLETED'];
BEGIN
  SELECT id INTO driver_id
  FROM drivers
  WHERE auth_user_id = auth.uid()
    AND is_active = true;

  IF driver_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Driver not found'
    );
  END IF;

  IF NOT (p_status = ANY(valid_statuses)) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Invalid status: ' || p_status
    );
  END IF;

  SELECT status::text, assigned_vehicle_id
    INTO current_status, assigned_vehicle
  FROM booking_legs
  WHERE id = p_leg_id
    AND assigned_driver_id = driver_id;

  IF current_status IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Job not assigned to this driver'
    );
  END IF;

  IF p_status IN ('EN_ROUTE', 'STARTED')
     AND upper(current_status) IN ('ASSIGNED', 'PENDING', 'ACCEPTED') THEN
    eligibility := public.driver_job_eligibility(driver_id, assigned_vehicle, p_leg_id);
    IF COALESCE((eligibility ->> 'ok')::boolean, false) IS NOT TRUE THEN
      RAISE EXCEPTION 'Driver is not eligible to start this trip'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  UPDATE booking_legs
  SET
    status = p_status::leg_status,
    updated_at = NOW(),
    started_at = CASE
      WHEN p_status IN ('EN_ROUTE', 'STARTED') AND started_at IS NULL THEN NOW()
      ELSE started_at
    END,
    arrived_at_pickup = CASE
      WHEN p_status = 'ARRIVED' AND arrived_at_pickup IS NULL THEN NOW()
      ELSE arrived_at_pickup
    END,
    waiting_started_at = CASE
      WHEN p_status = 'ARRIVED' AND waiting_started_at IS NULL THEN NOW()
      ELSE waiting_started_at
    END,
    passenger_onboard_at = CASE
      WHEN p_status IN ('ONBOARD', 'IN_PROGRESS') AND passenger_onboard_at IS NULL THEN NOW()
      ELSE passenger_onboard_at
    END,
    completed_at = CASE
      WHEN p_status = 'COMPLETED' AND completed_at IS NULL THEN NOW()
      ELSE completed_at
    END
  WHERE id = p_leg_id;

  SELECT jsonb_build_object(
    'job_id', id,
    'status', status,
    'updated_at', updated_at
  ) INTO job_data
  FROM booking_legs
  WHERE id = p_leg_id;

  RETURN jsonb_build_object(
    'success', true,
    'data', job_data
  );
END;
$$;
