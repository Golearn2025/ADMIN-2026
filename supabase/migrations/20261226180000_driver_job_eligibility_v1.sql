-- Single server-side eligibility decision for dispatch, offers, accept and assign.
-- Local/review migration. Does not cancel existing bookings or change GPS/storage.

CREATE OR REPLACE FUNCTION public.driver_job_eligibility(
  p_driver_id uuid,
  p_vehicle_id uuid DEFAULT NULL,
  p_leg_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  driver_row public.drivers%ROWTYPE;
  vehicle_row public.vehicles%ROWTYPE;
  compliance_row public.driver_compliance_v3%ROWTYPE;
  reasons jsonb := '[]'::jsonb;
  blocking boolean := false;
  selected_vehicle_id uuid;
  leg_category text;
  leg_model text;
  driver_authority text;
  vehicle_authority text;
  mot_due date;
  mot_exempt boolean;
  hire_reward text;
  today_london date := (now() AT TIME ZONE 'Europe/London')::date;
BEGIN
  IF p_driver_id IS NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'blocking', true,
      'reasons', jsonb_build_array(jsonb_build_object(
        'code', 'DRIVER_REQUIRED',
        'severity', 'block',
        'message', 'A driver is required.'
      ))
    );
  END IF;

  SELECT * INTO driver_row
  FROM public.drivers
  WHERE id = p_driver_id
    AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', false,
      'blocking', true,
      'reasons', jsonb_build_array(jsonb_build_object(
        'code', 'DRIVER_NOT_FOUND',
        'severity', 'block',
        'message', 'Driver account was not found.'
      ))
    );
  END IF;

  IF driver_row.is_active IS NOT TRUE THEN
    reasons := reasons || jsonb_build_array(jsonb_build_object(
      'code', 'ACCOUNT_INACTIVE',
      'severity', 'block',
      'message', 'Driver account is not active.'
    ));
    blocking := true;
  END IF;

  IF driver_row.is_approved IS NOT TRUE OR driver_row.status IS DISTINCT FROM 'approved' THEN
    reasons := reasons || jsonb_build_array(jsonb_build_object(
      'code', 'DRIVER_NOT_APPROVED',
      'severity', 'block',
      'message', 'Driver is not approved.'
    ));
    blocking := true;
  END IF;

  IF driver_row.status IN ('suspended', 'inactive') THEN
    reasons := reasons || jsonb_build_array(jsonb_build_object(
      'code', 'DRIVER_SUSPENDED_OR_INACTIVE',
      'severity', 'block',
      'message', 'Driver is suspended or inactive.'
    ));
    blocking := true;
  END IF;

  selected_vehicle_id := p_vehicle_id;
  IF selected_vehicle_id IS NULL THEN
    SELECT v.id INTO selected_vehicle_id
    FROM public.vehicles v
    WHERE v.driver_id = p_driver_id
      AND v.status = 'active'
      AND v.deleted_at IS NULL
    ORDER BY v.updated_at DESC NULLS LAST
    LIMIT 1;
  END IF;

  IF selected_vehicle_id IS NULL THEN
    reasons := reasons || jsonb_build_array(jsonb_build_object(
      'code', 'NO_ACTIVE_VEHICLE',
      'severity', 'block',
      'message', 'Driver has no active vehicle.'
    ));
    blocking := true;
  ELSE
    SELECT * INTO vehicle_row
    FROM public.vehicles
    WHERE id = selected_vehicle_id
      AND deleted_at IS NULL;

    IF NOT FOUND OR vehicle_row.driver_id IS DISTINCT FROM p_driver_id THEN
      reasons := reasons || jsonb_build_array(jsonb_build_object(
        'code', 'VEHICLE_NOT_ASSOCIATED',
        'severity', 'block',
        'message', 'Selected vehicle is not associated with this driver.'
      ));
      blocking := true;
    ELSIF vehicle_row.status IS DISTINCT FROM 'active' THEN
      reasons := reasons || jsonb_build_array(jsonb_build_object(
        'code', 'VEHICLE_INACTIVE',
        'severity', 'block',
        'message', 'Selected vehicle is not active.'
      ));
      blocking := true;
    END IF;
  END IF;

  SELECT * INTO compliance_row
  FROM public.driver_compliance_v3
  WHERE driver_id = p_driver_id;

  IF FOUND THEN
    IF compliance_row.compliance_status = 'missing' THEN
      reasons := reasons || jsonb_build_array(jsonb_build_object(
        'code', 'MISSING_REQUIRED_DOCUMENTS',
        'severity', 'block',
        'message', 'Required driver or vehicle documents are missing or not approved.'
      ));
      blocking := true;
    ELSIF compliance_row.compliance_status = 'expired' THEN
      reasons := reasons || jsonb_build_array(jsonb_build_object(
        'code', 'EXPIRED_REQUIRED_DOCUMENTS',
        'severity', 'block',
        'message', 'A required document has expired.'
      ));
      blocking := true;
    ELSIF compliance_row.compliance_status = 'no_vehicle' THEN
      reasons := reasons || jsonb_build_array(jsonb_build_object(
        'code', 'NO_ACTIVE_VEHICLE',
        'severity', 'block',
        'message', 'Driver has no vehicle on record.'
      ));
      blocking := true;
    END IF;
  END IF;

  SELECT dd.issuing_authority INTO driver_authority
  FROM public.driver_documents dd
  WHERE dd.driver_id = p_driver_id
    AND dd.document_type = 'pco_licence'
  ORDER BY dd.created_at DESC NULLS LAST
  LIMIT 1;

  IF selected_vehicle_id IS NOT NULL THEN
    SELECT vd.issuing_authority INTO vehicle_authority
    FROM public.vehicle_documents vd
    WHERE vd.vehicle_id = selected_vehicle_id
      AND vd.document_type = 'phv_licence'
    ORDER BY vd.created_at DESC NULLS LAST
    LIMIT 1;
  END IF;

  IF driver_authority IS NOT NULL AND vehicle_authority IS NOT NULL
     AND lower(trim(driver_authority)) IS DISTINCT FROM lower(trim(vehicle_authority))
     AND lower(trim(driver_authority)) NOT IN ('other', 'unknown', 'needs checking')
     AND lower(trim(vehicle_authority)) NOT IN ('other', 'unknown', 'needs checking') THEN
    reasons := reasons || jsonb_build_array(jsonb_build_object(
      'code', 'AUTHORITY_MISMATCH',
      'severity', 'block',
      'message', 'Driver and vehicle licensing authorities do not match.'
    ));
    blocking := true;
  END IF;

  IF selected_vehicle_id IS NOT NULL THEN
    SELECT mot_due.compliance_due, mot_due.exempt
      INTO mot_due, mot_exempt
    FROM public.admin_vehicle_register_v1 reg
    JOIN LATERAL public.admin_mot_operator_due(
      driver_authority,
      vehicle_authority,
      reg.mot_test_date,
      COALESCE(reg.mot_certificate_expiry::text, reg.mot_expiry::text),
      reg.v5c_first_registration_date::text,
      today_london
    ) mot_due ON true
    WHERE reg.vehicle_id = selected_vehicle_id;

    IF mot_exempt IS TRUE THEN
      reasons := reasons || jsonb_build_array(jsonb_build_object(
        'code', 'MOT_EXEMPT',
        'severity', 'info',
        'message', 'MOT exemption applies for this vehicle.'
      ));
    ELSIF mot_due IS NOT NULL AND mot_due < today_london THEN
      reasons := reasons || jsonb_build_array(jsonb_build_object(
        'code', 'MOT_OPERATOR_DUE_EXPIRED',
        'severity', 'block',
        'message', 'Operator MOT due date has passed.'
      ));
      blocking := true;
    END IF;

    SELECT ins_fields.fields ->> 'hire_and_reward'
      INTO hire_reward
    FROM public.vehicle_documents vd
    LEFT JOIN public.document_field_sets ins_fields
      ON ins_fields.document_id = vd.id
     AND ins_fields.layer = 'admin_confirmed'
    WHERE vd.vehicle_id = selected_vehicle_id
      AND vd.document_type = 'insurance_certificate'
    ORDER BY vd.created_at DESC NULLS LAST
    LIMIT 1;

    IF lower(coalesce(hire_reward, '')) IN ('false', 'no', '0') THEN
      reasons := reasons || jsonb_build_array(jsonb_build_object(
        'code', 'INSURANCE_NOT_HIRE_AND_REWARD',
        'severity', 'block',
        'message', 'Insurance is confirmed without hire and reward cover.'
      ));
      blocking := true;
    ELSIF hire_reward IS NULL THEN
      reasons := reasons || jsonb_build_array(jsonb_build_object(
        'code', 'INSURANCE_COVER_UNVERIFIED',
        'severity', 'review',
        'message', 'Hire and reward insurance cover is not yet verified.'
      ));
    END IF;
  END IF;

  IF p_leg_id IS NOT NULL AND selected_vehicle_id IS NOT NULL AND vehicle_row.id IS NOT NULL THEN
    SELECT bl.vehicle_category_id, bl.vehicle_model_id
      INTO leg_category, leg_model
    FROM public.booking_legs bl
    WHERE bl.id = p_leg_id;

    IF leg_model IS NOT NULL AND vehicle_row.model_id IS DISTINCT FROM leg_model
       AND NOT (
         leg_model IN ('bmw-7-series', 'bmw-i7')
         AND vehicle_row.model_id IN ('bmw-7-series', 'bmw-i7')
       ) THEN
      reasons := reasons || jsonb_build_array(jsonb_build_object(
        'code', 'VEHICLE_MODEL_MISMATCH',
        'severity', 'block',
        'message', 'Selected vehicle does not match the booking model.'
      ));
      blocking := true;
    ELSIF leg_model IS NULL AND leg_category IS NOT NULL AND vehicle_row.category_id IS DISTINCT FROM leg_category THEN
      reasons := reasons || jsonb_build_array(jsonb_build_object(
        'code', 'VEHICLE_CATEGORY_MISMATCH',
        'severity', 'block',
        'message', 'Selected vehicle does not match the booking category.'
      ));
      blocking := true;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'ok', NOT blocking,
    'blocking', blocking,
    'driver_id', p_driver_id,
    'vehicle_id', selected_vehicle_id,
    'leg_id', p_leg_id,
    'reasons', reasons
  );
END;
$$;

REVOKE ALL ON FUNCTION public.driver_job_eligibility(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.driver_job_eligibility(uuid, uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.driver_accept_job(p_leg_id uuid, p_driver_id uuid DEFAULT NULL::uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  job_data JSONB;
  driver_id UUID;
  eligibility jsonb;
  chosen_vehicle uuid;
BEGIN
  SELECT id INTO driver_id
  FROM drivers
  WHERE auth_user_id = auth.uid()
    AND deleted_at IS NULL;

  IF driver_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Driver not found',
      'code', 'DRIVER_NOT_FOUND'
    );
  END IF;

  IF p_driver_id IS NOT NULL AND p_driver_id IS DISTINCT FROM driver_id THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Driver identity cannot be substituted',
      'code', 'DRIVER_ID_MISMATCH'
    );
  END IF;

  eligibility := public.driver_job_eligibility(driver_id, NULL, p_leg_id);
  IF COALESCE((eligibility ->> 'ok')::boolean, false) IS NOT TRUE THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Driver is not eligible for this job',
      'code', 'NOT_ELIGIBLE',
      'eligibility', eligibility
    );
  END IF;

  chosen_vehicle := NULLIF(eligibility ->> 'vehicle_id', '')::uuid;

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

  UPDATE booking_legs
  SET
    status = 'ASSIGNED'::leg_status,
    assigned_driver_id = driver_id,
    assigned_vehicle_id = COALESCE(chosen_vehicle, assigned_vehicle_id),
    assigned_at = NOW()
  WHERE id = p_leg_id
    AND assigned_driver_id IS NULL
    AND status = 'PENDING'::leg_status;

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
    'assigned_vehicle_id', assigned_vehicle_id,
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
  FROM (
    SELECT bl2.booking_id,
      bl2.vehicle_category_id,
      count(*)::integer AS cat_total,
      count(bl2.assigned_driver_id)::integer AS cat_assigned
    FROM booking_legs bl2
    JOIN bookings b2 ON b2.id = bl2.booking_id
    WHERE bl2.deleted_at IS NULL AND b2.booking_type = 'fleet'::booking_type AND b2.deleted_at IS NULL
    GROUP BY bl2.booking_id, bl2.vehicle_category_id
  ) sub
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
LEFT JOIN LATERAL (
  SELECT bl2.scheduled_at
  FROM booking_legs bl2
  WHERE bl2.booking_id = bl.booking_id AND bl2.id <> bl.id AND bl2.deleted_at IS NULL
  ORDER BY bl2.leg_number
  LIMIT 1
) partner ON true
LEFT JOIN LATERAL (
  SELECT count(*)::integer AS stops_count,
    jsonb_agg(jsonb_build_object('stop_order', s.ord, 'lat', ((s.item -> 'coordinates'::text) ->> 'lat'::text)::numeric, 'lng', ((s.item -> 'coordinates'::text) ->> 'lng'::text)::numeric, 'preview', COALESCE(NULLIF(TRIM(BOTH FROM concat_ws(' • '::text, NULLIF(TRIM(BOTH FROM s.item ->> 'outcode'::text), ''::text), NULLIF(TRIM(BOTH FROM s.item ->> 'city'::text), ''::text))), ''::text), NULLIF(TRIM(BOTH FROM s.item ->> 'area'::text), ''::text), 'Stop'::text)) ORDER BY s.ord) AS stops_preview
  FROM jsonb_array_elements(
    CASE WHEN jsonb_typeof(bl.stops_raw) = 'array'::text THEN bl.stops_raw ELSE '[]'::jsonb END
  ) WITH ORDINALITY s(item, ord)
) stop_agg ON true
LEFT JOIN LATERAL (
  SELECT jsonb_object_agg(g.item_group, g.names) AS addons_by_group
  FROM (
    SELECT si.item_group, jsonb_agg(si.name ORDER BY si.display_order) AS names
    FROM jsonb_array_elements_text(
      CASE WHEN jsonb_typeof(bl.addons) = 'array'::text THEN bl.addons ELSE '[]'::jsonb END
    ) ak(value)
    JOIN service_items si ON si.id = ak.value AND si.is_active = true
    GROUP BY si.item_group
  ) g
) addons_agg ON true
LEFT JOIN LATERAL (
  SELECT enrich_paid_upgrades_enriched(bl.addons, b.trip_configuration_raw) AS paid_upgrades_enriched,
    sum_paid_upgrades_driver_pence(bl.addons, b.trip_configuration_raw) AS paid_extras_pence
) upgrades_agg ON true
WHERE bl.deleted_at IS NULL
  AND bl.status = 'PENDING'::leg_status
  AND bl.assigned_driver_id IS NULL
  AND bl.scheduled_at >= (now() - '01:00:00'::interval)
  AND EXISTS (
    SELECT 1
    FROM drivers d
    JOIN vehicles v ON v.driver_id = d.id AND v.status = 'active'::text AND v.deleted_at IS NULL
    WHERE d.auth_user_id = auth.uid()
      AND d.deleted_at IS NULL
      AND d.is_approved = true
      AND d.is_active = true
      AND d.status = 'approved'
      AND (
        bl.vehicle_model_id IS NOT NULL AND (
          v.model_id = bl.vehicle_model_id
          OR (bl.vehicle_model_id IN ('bmw-7-series', 'bmw-i7') AND v.model_id IN ('bmw-7-series', 'bmw-i7'))
        )
        OR bl.vehicle_model_id IS NULL AND bl.vehicle_category_id IS NOT NULL AND v.category_id = bl.vehicle_category_id
      )
      AND job_offer_wave_allows_driver(bl.id, d.id)
      AND COALESCE((public.driver_job_eligibility(d.id, v.id, bl.id) ->> 'ok')::boolean, false)
  );

CREATE OR REPLACE VIEW public.admin_future_ineligible_bookings_v1 AS
SELECT
  b.id AS booking_id,
  b.organization_id,
  b.reference AS booking_reference,
  bl.id AS booking_leg_id,
  bl.scheduled_at,
  bl.assigned_driver_id AS driver_id,
  bl.assigned_vehicle_id AS vehicle_id,
  public.driver_job_eligibility(bl.assigned_driver_id, bl.assigned_vehicle_id, bl.id) AS eligibility
FROM booking_legs bl
JOIN bookings b ON b.id = bl.booking_id
WHERE bl.deleted_at IS NULL
  AND b.deleted_at IS NULL
  AND bl.assigned_driver_id IS NOT NULL
  AND bl.status::text NOT IN ('COMPLETED', 'CANCELLED', 'EN_ROUTE', 'ARRIVED', 'STARTED', 'ONBOARD', 'IN_PROGRESS')
  AND bl.scheduled_at >= now()
  AND COALESCE((public.driver_job_eligibility(bl.assigned_driver_id, bl.assigned_vehicle_id, bl.id) ->> 'ok')::boolean, false) IS NOT TRUE;

GRANT SELECT ON public.admin_future_ineligible_bookings_v1 TO authenticated, service_role;

CREATE OR REPLACE VIEW public.admin_driver_register_v1 AS
SELECT d.id AS driver_id,
  d.organization_id,
  d.profile_photo_url AS photograph,
  d.last_name AS surname,
  d.first_name AS first_and_middle_names,
  TRIM(BOTH FROM concat_ws(' '::text, d.first_name, d.last_name)) AS driver_name,
  d.email,
  d.phone,
  d.is_active,
  d.is_approved,
  d.status AS platform_status,
  COALESCE(r.address, pco_fields.fields ->> 'address'::text, dl_fields.fields ->> 'address'::text) AS address,
  r.postcode,
  COALESCE(r.date_of_birth, e.date_of_birth) AS date_of_birth,
  r.national_insurance_number,
  COALESCE(pco.licence_number, pco_fields.fields ->> 'licence_number'::text) AS phv_licence_number,
  COALESCE(pco.issuing_authority, pco_fields.fields ->> 'issuing_authority'::text) AS phv_issuing_authority,
  pco.expiry_date AS phv_licence_expiry,
  r.call_sign,
  avail.started_on AS date_first_available,
  avail.ended_on AS date_of_leaving,
  avail.restart_on AS restart_date,
  avail.finish_on AS finish_date,
  dl.file_url IS NOT NULL AS has_driving_licence_copy,
  pco.file_url IS NOT NULL AS has_phv_licence_copy,
  COALESCE(dl.licence_number, dl_fields.fields ->> 'licence_number'::text) AS dvla_licence_number,
  dl.expiry_date AS dvla_licence_expiry,
  dl_fields.fields ->> 'issue_date'::text AS dvla_issue_date,
  pco_fields.fields ->> 'issue_date'::text AS phv_issue_date,
  r.right_to_work_status,
  r.right_to_work_checked_on,
  lv.verified_at AS last_verification_at,
  lv.result AS verification_result,
  lv.checked_by_name AS verified_by_name,
  c.can_receive_jobs,
  c.compliance_status,
  d.created_at,
  d.operator_licence_authority,
  d.operator_licence_number
FROM drivers d
LEFT JOIN compliance_driver_register r ON r.driver_id = d.id
LEFT JOIN driver_profile_extended e ON e.driver_id = d.id
LEFT JOIN driver_compliance_v3 c ON c.driver_id = d.id
LEFT JOIN LATERAL (
  SELECT dd.licence_number, dd.issuing_authority, dd.expiry_date, dd.file_url, dd.id
  FROM driver_documents dd
  WHERE dd.driver_id = d.id AND dd.document_type = 'pco_licence'::text
  ORDER BY dd.created_at DESC NULLS LAST
  LIMIT 1
) pco ON true
LEFT JOIN LATERAL (
  SELECT dd.licence_number, dd.expiry_date, dd.file_url, dd.id
  FROM driver_documents dd
  WHERE dd.driver_id = d.id AND dd.document_type = 'driving_licence'::text
  ORDER BY dd.created_at DESC NULLS LAST
  LIMIT 1
) dl ON true
LEFT JOIN document_field_sets pco_fields ON pco_fields.document_id = pco.id AND pco_fields.layer = 'admin_confirmed'::text
LEFT JOIN document_field_sets dl_fields ON dl_fields.document_id = dl.id AND dl_fields.layer = 'admin_confirmed'::text
LEFT JOIN LATERAL (
  SELECT p.started_on, p.ended_on, p.restart_on, p.finish_on
  FROM compliance_driver_availability_periods p
  WHERE p.driver_id = d.id
  ORDER BY p.started_on DESC
  LIMIT 1
) avail ON true
LEFT JOIN LATERAL (
  SELECT v.verified_at, v.result, v.checked_by_name
  FROM licence_verifications v
  WHERE v.driver_id = d.id AND v.entity_type = 'driver_phv'::text
  ORDER BY v.verified_at DESC
  LIMIT 1
) lv ON true
WHERE d.deleted_at IS NULL;

CREATE OR REPLACE VIEW public.admin_vehicle_register_v1 AS
SELECT v.id AS vehicle_id,
  v.organization_id,
  v.driver_id,
  TRIM(BOTH FROM concat_ws(' '::text, d.first_name, d.last_name)) AS driver_name,
  COALESCE(NULLIF(v.make, ''), v5c_fields.fields ->> 'vehicle_make'::text, phv_fields.fields ->> 'vehicle_make'::text) AS make,
  COALESCE(NULLIF(v.model, ''), v5c_fields.fields ->> 'vehicle_model'::text, phv_fields.fields ->> 'vehicle_model'::text) AS model,
  v.license_plate AS registration_number,
  v.year,
  COALESCE(vr.colour, v5c_fields.fields ->> 'vehicle_colour'::text, v.color_id) AS colour,
  COALESCE(vr.keeper_name, v5c_fields.fields ->> 'keeper_name'::text) AS keeper_name,
  COALESCE(vr.keeper_address, v5c_fields.fields ->> 'keeper_address'::text) AS keeper_address,
  avail.started_on AS start_date,
  avail.ceased_on AS vehicle_ceased_date,
  mot.file_url IS NOT NULL AS has_mot_copy,
  ins.file_url IS NOT NULL AS has_insurance_copy,
  v5c.file_url IS NOT NULL AS has_v5c_copy,
  COALESCE(phv.licence_number, phv_fields.fields ->> 'licence_number'::text) AS phv_licence_number,
  COALESCE(phv.issuing_authority, phv_fields.fields ->> 'issuing_authority'::text) AS phv_issuing_authority,
  phv.expiry_date AS phv_licence_expiry,
  phv_fields.fields ->> 'issue_date'::text AS phv_issue_date,
  COALESCE(ins_fields.fields ->> 'policy_number'::text, ins_fields.fields ->> 'certificate_number'::text) AS insurance_number,
  ins_fields.fields ->> 'insurance_provider'::text AS insurance_provider,
  ins_fields.fields ->> 'policy_start_date'::text AS insurance_start_date,
  ins.expiry_date AS insurance_expiry,
  ins_fields.fields ->> 'hire_and_reward'::text AS hire_and_reward,
  ins_fields.fields ->> 'covered_driver_names'::text AS covered_drivers,
  ins_fields.fields ->> 'covered_vehicle_registrations'::text AS covered_vehicles,
  mot_fields.fields ->> 'mot_test_number'::text AS mot_certificate_number,
  COALESCE(mot_due.test_date::text, mot_fields.fields ->> 'test_date'::text) AS mot_test_date,
  mot_due.compliance_due AS mot_expiry,
  lv.verified_at AS last_verification_at,
  lv.result AS verification_result,
  lv.checked_by_name AS verified_by_name,
  v.status AS vehicle_status,
  mot_due.certificate_expiry AS mot_certificate_expiry,
  mot_due.operator_due AS mot_operator_due,
  mot_due.rule AS mot_rule,
  mot_due.exempt AS mot_exempt,
  mot_due.needs_date_check AS mot_needs_date_check,
  mot_due.first_registration_date AS v5c_first_registration_date,
  mot_due.authority AS mot_authority
FROM vehicles v
JOIN drivers d ON d.id = v.driver_id
LEFT JOIN compliance_vehicle_register vr ON vr.vehicle_id = v.id
LEFT JOIN LATERAL (
  SELECT p.started_on, p.ceased_on
  FROM compliance_vehicle_availability_periods p
  WHERE p.vehicle_id = v.id
  ORDER BY p.started_on DESC
  LIMIT 1
) avail ON true
LEFT JOIN LATERAL (
  SELECT vd.id, vd.licence_number, vd.issuing_authority, vd.expiry_date, vd.file_url
  FROM vehicle_documents vd
  WHERE vd.vehicle_id = v.id AND vd.document_type = 'phv_licence'::text
  ORDER BY vd.created_at DESC NULLS LAST
  LIMIT 1
) phv ON true
LEFT JOIN LATERAL (
  SELECT vd.id, vd.expiry_date, vd.file_url
  FROM vehicle_documents vd
  WHERE vd.vehicle_id = v.id AND vd.document_type = 'insurance_certificate'::text
  ORDER BY vd.created_at DESC NULLS LAST
  LIMIT 1
) ins ON true
LEFT JOIN LATERAL (
  SELECT vd.id, vd.expiry_date, vd.file_url
  FROM vehicle_documents vd
  WHERE vd.vehicle_id = v.id AND vd.document_type = 'mot_certificate'::text
  ORDER BY vd.created_at DESC NULLS LAST
  LIMIT 1
) mot ON true
LEFT JOIN LATERAL (
  SELECT vd.id, vd.file_url
  FROM vehicle_documents vd
  WHERE vd.vehicle_id = v.id AND vd.document_type = 'v5c_logbook'::text
  ORDER BY vd.created_at DESC NULLS LAST
  LIMIT 1
) v5c ON true
LEFT JOIN document_field_sets phv_fields ON phv_fields.document_id = phv.id AND phv_fields.layer = 'admin_confirmed'::text
LEFT JOIN document_field_sets ins_fields ON ins_fields.document_id = ins.id AND ins_fields.layer = 'admin_confirmed'::text
LEFT JOIN document_field_sets mot_fields ON mot_fields.document_id = mot.id AND mot_fields.layer = 'admin_confirmed'::text
LEFT JOIN document_field_sets v5c_fields ON v5c_fields.document_id = v5c.id AND v5c_fields.layer = 'admin_confirmed'::text
LEFT JOIN LATERAL (
  SELECT dd.issuing_authority
  FROM driver_documents dd
  WHERE dd.driver_id = d.id AND dd.document_type = 'pco_licence'::text
  ORDER BY dd.created_at DESC NULLS LAST
  LIMIT 1
) pco ON true
LEFT JOIN LATERAL admin_mot_operator_due(
  pco.issuing_authority,
  phv.issuing_authority,
  admin_best_document_field(mot.id, 'test_date'::text),
  COALESCE(mot.expiry_date::text, admin_best_document_field(mot.id, 'expiry_date'::text)),
  admin_best_document_field(v5c.id, 'first_registration_date'::text)
) mot_due(authority, rule, test_date, certificate_expiry, first_registration_date, operator_due, compliance_due, exempt, needs_date_check) ON true
LEFT JOIN LATERAL (
  SELECT x.verified_at, x.result, x.checked_by_name
  FROM licence_verifications x
  WHERE x.vehicle_id = v.id AND x.entity_type = 'vehicle_phv'::text
  ORDER BY x.verified_at DESC
  LIMIT 1
) lv ON true
WHERE v.deleted_at IS NULL AND d.deleted_at IS NULL;
