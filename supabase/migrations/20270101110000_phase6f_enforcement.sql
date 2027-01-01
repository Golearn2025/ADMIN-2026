-- Phase 6F production enforcement.
-- Replaces live accept, offers visibility and trip start so the central engine decides jobs.
-- Function signatures stay the same for the installed Driver App.
-- Does not change account approvals, bookings, pricing or notifications.
-- Rollback: supabase/migrations/rollback/20270101110000_phase6f_enforcement_rollback.sql

CREATE OR REPLACE FUNCTION public.driver_accept_job(p_leg_id uuid, p_driver_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  job_data JSONB;
  driver_id UUID;
  auth_driver_id UUID;
  eligibility jsonb;
BEGIN
  SELECT id INTO auth_driver_id
  FROM drivers
  WHERE auth_user_id = auth.uid()
    AND deleted_at IS NULL
  LIMIT 1;

  IF auth_driver_id IS NOT NULL THEN
    IF p_driver_id IS NOT NULL AND p_driver_id IS DISTINCT FROM auth_driver_id THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', 'Driver identity does not match the authenticated account'
      );
    END IF;
    driver_id := auth_driver_id;
  ELSIF p_driver_id IS NOT NULL THEN
    driver_id := p_driver_id;
  ELSE
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Driver not found or not approved'
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM drivers
    WHERE id = driver_id
      AND is_active = true
      AND is_approved = true
      AND deleted_at IS NULL
  ) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Driver not found or not approved'
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM booking_legs
    WHERE id = p_leg_id
      AND status = 'PENDING'::leg_status
      AND assigned_driver_id IS NULL
  ) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Job not available for acceptance'
    );
  END IF;

  IF NOT public.job_offer_wave_allows_driver(p_leg_id, driver_id) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Job reserved for another driver'
    );
  END IF;

  eligibility := public.driver_job_eligibility(driver_id, NULL, p_leg_id);
  IF coalesce((eligibility ->> 'ok')::boolean, false) IS NOT TRUE THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', coalesce(eligibility -> 'reasons' -> 0 ->> 'message', 'Driver is not eligible for this job')
    );
  END IF;

  UPDATE booking_legs
  SET
    status = 'ASSIGNED'::leg_status,
    assigned_driver_id = driver_id,
    assigned_at = NOW()
  WHERE id = p_leg_id
    AND status = 'PENDING'::leg_status
    AND assigned_driver_id IS NULL;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Job not available for acceptance'
    );
  END IF;

  UPDATE public.job_dispatch_runs
  SET status = 'accepted',
      accepted_at = now(),
      updated_at = now()
  WHERE booking_leg_id = p_leg_id
    AND status = 'active';

  SELECT jsonb_build_object(
    'job_id', id,
    'status', status,
    'assigned_driver_id', assigned_driver_id,
    'assigned_at', assigned_at
  ) INTO job_data
  FROM booking_legs
  WHERE id = p_leg_id;

  RETURN jsonb_build_object(
    'success', true,
    'data', job_data
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.driver_accept_job(p_driver_id uuid, p_vehicle_id uuid, p_booking_leg_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
    v_already_assigned UUID;
    v_vehicle_valid BOOLEAN;
    v_auth_driver UUID;
    eligibility jsonb;
BEGIN
    SELECT id INTO v_auth_driver
    FROM drivers
    WHERE auth_user_id = auth.uid()
      AND deleted_at IS NULL
    LIMIT 1;

    IF v_auth_driver IS NOT NULL AND v_auth_driver IS DISTINCT FROM p_driver_id THEN
        RETURN FALSE;
    END IF;

    SELECT assigned_driver_id
    INTO v_already_assigned
    FROM booking_legs
    WHERE id = p_booking_leg_id
    FOR UPDATE;

    IF v_already_assigned IS NOT NULL THEN
        RETURN FALSE;
    END IF;

    IF NOT public.job_offer_wave_allows_driver(p_booking_leg_id, p_driver_id) THEN
        RETURN FALSE;
    END IF;

    SELECT can_receive_jobs
    INTO v_vehicle_valid
    FROM driver_app_vehicle
    WHERE vehicle_id = p_vehicle_id
      AND driver_id = p_driver_id;

    eligibility := public.driver_job_eligibility(p_driver_id, p_vehicle_id, p_booking_leg_id);
    IF coalesce((eligibility ->> 'ok')::boolean, false) IS NOT TRUE THEN
        RETURN FALSE;
    END IF;

    IF v_vehicle_valid IS NOT TRUE AND coalesce((eligibility ->> 'ok')::boolean, false) IS NOT TRUE THEN
        RETURN FALSE;
    END IF;

    UPDATE booking_legs
    SET
        assigned_driver_id = p_driver_id,
        assigned_vehicle_id = p_vehicle_id,
        status = 'ACCEPTED',
        assigned_at = NOW()
    WHERE id = p_booking_leg_id
      AND assigned_driver_id IS NULL;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    UPDATE public.job_dispatch_runs
    SET status = 'accepted',
        accepted_at = now(),
        updated_at = now()
    WHERE booking_leg_id = p_booking_leg_id
      AND status = 'active';

    RETURN TRUE;
END;
$function$;

CREATE OR REPLACE FUNCTION public.driver_update_job_status(p_leg_id uuid, p_status text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  job_data JSONB;
  driver_id UUID;
  vehicle_id UUID;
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

  SELECT assigned_vehicle_id INTO vehicle_id
  FROM booking_legs
  WHERE id = p_leg_id
    AND assigned_driver_id = driver_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Job not assigned to this driver'
    );
  END IF;

  IF p_status IN ('EN_ROUTE', 'STARTED', 'ARRIVED', 'ONBOARD', 'IN_PROGRESS') THEN
    eligibility := public.driver_job_eligibility(driver_id, vehicle_id, p_leg_id);
    IF coalesce((eligibility ->> 'ok')::boolean, false) IS NOT TRUE THEN
      RETURN jsonb_build_object(
        'success', false,
        'error', coalesce(eligibility -> 'reasons' -> 0 ->> 'message', 'Driver is not eligible to start this job')
      );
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
$function$;

CREATE OR REPLACE VIEW public.driver_job_offers_v2 AS
 WITH latest_payment AS (
         SELECT DISTINCT ON (bp.booking_id) bp.booking_id,
            bp.status AS payment_status
           FROM booking_payments bp
          WHERE bp.deleted_at IS NULL
          ORDER BY bp.booking_id, bp.created_at DESC
        ), fleet_summary AS (
         SELECT sub.booking_id,
            sum(sub.cat_total)::integer AS fleet_total_vehicles,
            sum(sub.cat_assigned)::integer AS fleet_total_assigned,
            jsonb_object_agg(sub.vehicle_category_id, jsonb_build_object('needed', sub.cat_total, 'assigned', sub.cat_assigned)) AS fleet_by_category
           FROM ( SELECT bl2.booking_id,
                    bl2.vehicle_category_id,
                    count(*)::integer AS cat_total,
                    count(bl2.assigned_driver_id)::integer AS cat_assigned
                   FROM booking_legs bl2
                     JOIN bookings b2 ON b2.id = bl2.booking_id
                  WHERE bl2.deleted_at IS NULL AND b2.booking_type = 'fleet'::booking_type AND b2.deleted_at IS NULL
                  GROUP BY bl2.booking_id, bl2.vehicle_category_id) sub
          GROUP BY sub.booking_id
        )
 SELECT bl.id AS job_id,
    bl.booking_id,
    bl.organization_id,
    b.reference AS booking_reference,
    b.booking_type,
    b.currency,
    bl.leg_number,
    bl.leg_kind,
    bl.status AS leg_status,
        CASE
            WHEN lower(COALESCE(bl.leg_kind::text, ''::text)) = 'return'::text THEN format_location_preview(COALESCE(b.trip_configuration_raw -> 'returnPickup'::text, b.trip_configuration_raw -> 'dropoff'::text))
            ELSE format_location_preview(b.trip_configuration_raw -> 'pickup'::text)
        END AS pickup_preview,
        CASE
            WHEN lower(COALESCE(bl.leg_kind::text, ''::text)) = 'return'::text THEN format_location_preview(COALESCE(b.trip_configuration_raw -> 'returnDropoff'::text, b.trip_configuration_raw -> 'pickup'::text))
            ELSE format_location_preview(b.trip_configuration_raw -> 'dropoff'::text)
        END AS dropoff_preview,
    bl.pickup_lat,
    bl.pickup_lng,
    bl.dropoff_lat,
    bl.dropoff_lng,
    bl.distance_miles,
    bl.duration_min,
    bl.vehicle_category_id,
    bl.vehicle_model_id,
    bl.scheduled_at,
    bl.created_at,
    b.passenger_count,
    b.bag_count,
    b.custom_requirements AS notes,
    b.hours_requested,
    b.days_requested,
    driver_offer_base_payout_for_leg(bl.id, bl.scheduled_at, bl.organization_id) AS driver_payout_pence,
    b.currency AS payout_currency,
    resolve_payout_tier_factor(bl.scheduled_at, bl.organization_id, resolve_driver_payout_tier_group(b.booking_type::text, b.hours_requested, b.days_requested), bl.vehicle_category_id) AS current_payout_factor,
    GREATEST(EXTRACT(epoch FROM bl.scheduled_at - now()) / 3600.0, 0::numeric) AS hours_until_job,
    bl.flight_number,
    bl.preferences AS preferences_json,
    fs.fleet_total_vehicles,
    fs.fleet_total_assigned,
    fs.fleet_by_category,
    COALESCE(stop_agg.stops_count, 0) AS stops_count,
    COALESCE(stop_agg.stops_preview, '[]'::jsonb) AS stops_preview,
    COALESCE(addons_agg.addons_by_group, '{}'::jsonb) AS addons_by_group,
    COALESCE(upgrades_agg.paid_upgrades_enriched, '[]'::jsonb) AS paid_upgrades_enriched,
    COALESCE(upgrades_agg.paid_extras_pence, 0) AS paid_extras_pence,
    partner.scheduled_at AS partner_leg_scheduled_at,
    b.end_at AS booking_end_at
   FROM booking_legs bl
     JOIN bookings b ON b.id = bl.booking_id AND b.deleted_at IS NULL AND b.status = 'CONFIRMED'::booking_status
     JOIN latest_payment lp ON lp.booking_id = b.id AND lp.payment_status = 'succeeded'::payment_status
     LEFT JOIN fleet_summary fs ON fs.booking_id = b.id
     LEFT JOIN LATERAL ( SELECT bl2.scheduled_at
           FROM booking_legs bl2
          WHERE bl2.booking_id = bl.booking_id AND bl2.id <> bl.id AND bl2.deleted_at IS NULL
          ORDER BY bl2.leg_number
         LIMIT 1) partner ON true
     LEFT JOIN LATERAL ( SELECT count(*)::integer AS stops_count,
            jsonb_agg(jsonb_build_object('stop_order', s.ord, 'lat', ((s.item -> 'coordinates'::text) ->> 'lat'::text)::numeric, 'lng', ((s.item -> 'coordinates'::text) ->> 'lng'::text)::numeric, 'preview', COALESCE(NULLIF(TRIM(BOTH FROM concat_ws(' • '::text, NULLIF(TRIM(BOTH FROM s.item ->> 'outcode'::text), ''::text), NULLIF(TRIM(BOTH FROM s.item ->> 'city'::text), ''::text))), ''::text), NULLIF(TRIM(BOTH FROM s.item ->> 'area'::text), ''::text), 'Stop'::text)) ORDER BY s.ord) AS stops_preview
           FROM jsonb_array_elements(
                CASE
                    WHEN jsonb_typeof(bl.stops_raw) = 'array'::text THEN bl.stops_raw
                    ELSE '[]'::jsonb
                END) WITH ORDINALITY s(item, ord)) stop_agg ON true
     LEFT JOIN LATERAL ( SELECT jsonb_object_agg(g.item_group, g.names) AS addons_by_group
           FROM ( SELECT si.item_group,
                    jsonb_agg(si.name ORDER BY si.display_order) AS names
                   FROM jsonb_array_elements_text(
                        CASE
                            WHEN jsonb_typeof(bl.addons) = 'array'::text THEN bl.addons
                            ELSE '[]'::jsonb
                        END) ak(value)
                     JOIN service_items si ON si.id = ak.value AND si.is_active = true
                  GROUP BY si.item_group) g) addons_agg ON true
     LEFT JOIN LATERAL ( SELECT enrich_paid_upgrades_enriched(bl.addons, b.trip_configuration_raw) AS paid_upgrades_enriched,
            sum_paid_upgrades_driver_pence(bl.addons, b.trip_configuration_raw) AS paid_extras_pence) upgrades_agg ON true
  WHERE bl.deleted_at IS NULL AND bl.status = 'PENDING'::leg_status AND bl.assigned_driver_id IS NULL AND bl.scheduled_at >= (now() - '01:00:00'::interval) AND (EXISTS ( SELECT 1
           FROM drivers d
             JOIN vehicles v ON v.driver_id = d.id AND v.status = 'active'::text AND v.deleted_at IS NULL
          WHERE d.auth_user_id = auth.uid() AND d.deleted_at IS NULL AND (bl.vehicle_model_id IS NOT NULL AND v.model_id = bl.vehicle_model_id OR bl.vehicle_model_id IS NULL AND bl.vehicle_category_id IS NOT NULL AND v.category_id = bl.vehicle_category_id) AND job_offer_wave_allows_driver(bl.id, d.id)
            AND coalesce((public.driver_job_eligibility(d.id, v.id, bl.id) ->> 'ok')::boolean, false)));

GRANT SELECT ON public.driver_job_offers_v2 TO authenticated, anon, service_role;
NOTIFY pgrst, 'reload schema';
