-- Phase 6F correctness: lifecycle labels, confirmed dates only, MOT result, insurance H&R, photographs, MOT 6E deadline.
-- Does not by itself replace live accept/offers. Enforcement functions are in 20270101110000_phase6f_enforcement.sql.
-- OCR remains a proposal. Unconfirmed OCR dates no longer become operational values.

CREATE OR REPLACE FUNCTION public.admin_account_status_label(
  p_status text,
  p_is_approved boolean,
  p_is_active boolean
)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_status = 'suspended' THEN 'Suspended'
    WHEN p_status = 'inactive' THEN 'Inactive'
    WHEN p_status IN ('pending_approval', 'pending_review') THEN 'Pending Review'
    WHEN p_is_approved IS TRUE AND p_status IN ('approved', 'active') AND p_is_active IS TRUE THEN 'Approved / Active'
    WHEN p_is_approved IS TRUE AND p_is_active IS NOT TRUE THEN 'Inactive'
    ELSE 'Incomplete'
  END;
$$;

CREATE OR REPLACE FUNCTION public.resolve_operational_date(
  p_document_id uuid,
  p_key text,
  p_table text
)
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    public.admin_iso_date(public.document_layer_field(p_document_id, 'officially_verified', p_key))::text,
    public.admin_iso_date(public.document_layer_field(p_document_id, 'admin_confirmed', p_key))::text,
    public.admin_iso_date(public.document_layer_field(p_document_id, 'declared', p_key))::text,
    public.admin_iso_date(p_table)::text
  );
$$;

CREATE OR REPLACE FUNCTION public.document_current_expiry(p_document_id uuid, p_table_expiry date)
RETURNS date
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    public.admin_iso_date(public.document_layer_field(p_document_id, 'officially_verified', 'expiry_date')),
    public.admin_iso_date(public.document_layer_field(p_document_id, 'admin_confirmed', 'expiry_date')),
    public.admin_iso_date(public.document_layer_field(p_document_id, 'declared', 'expiry_date')),
    p_table_expiry
  );
$$;


CREATE OR REPLACE FUNCTION public.admin_mot_operator_due(
  p_driver_authority text,
  p_vehicle_authority text,
  p_test_date text,
  p_certificate_expiry text,
  p_first_registration text,
  p_grant_date text,
  p_today date DEFAULT (timezone('Europe/London', now()))::date
)
RETURNS TABLE (
  authority text,
  rule text,
  test_date date,
  certificate_expiry date,
  first_registration_date date,
  operator_due date,
  compliance_due date,
  exempt boolean,
  needs_date_check boolean
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_authority text := public.admin_driver_authority_bucket(p_driver_authority, p_vehicle_authority);
  v_test date := public.admin_iso_date(p_test_date);
  v_cert date := public.admin_iso_date(p_certificate_expiry);
  v_first date := public.admin_iso_date(p_first_registration);
  v_grant date := public.admin_iso_date(p_grant_date);
  v_rule text := 'certificate_annual';
  v_operator date := v_cert;
  v_exempt boolean := false;
  v_needs boolean := false;
  v_age integer;
  v_exempt_until date;
  v_second date;
BEGIN
  IF v_authority = 'TfL' THEN
    v_exempt_until := CASE WHEN v_first IS NOT NULL THEN (v_first + INTERVAL '12 months')::date ELSE NULL END;
    IF v_first IS NULL THEN
      v_rule := 'needs_date_check';
      v_operator := NULL;
      v_needs := true;
    ELSIF v_exempt_until IS NOT NULL AND p_today < v_exempt_until THEN
      v_rule := 'tfl_new_exempt';
      v_operator := v_exempt_until;
      v_exempt := true;
    ELSIF v_grant IS NULL THEN
      v_rule := 'needs_rule_review';
      v_operator := NULL;
      v_needs := true;
    ELSIF v_grant >= v_exempt_until THEN
      v_second := (v_grant + INTERVAL '6 months')::date;
      IF v_test IS NOT NULL AND v_test >= v_second THEN
        v_rule := 'tfl_second_mot_complete';
        v_operator := v_cert;
      ELSE
        v_rule := 'tfl_grant_6_months';
        v_operator := v_second;
        v_needs := v_test IS NULL;
      END IF;
    ELSE
      IF v_test IS NOT NULL AND v_test >= v_exempt_until AND v_cert IS NOT NULL AND p_today <= v_cert THEN
        v_rule := 'tfl_first_mot_after_exemption';
        v_operator := v_cert;
      ELSE
        v_rule := 'needs_rule_review';
        v_operator := NULL;
        v_needs := true;
      END IF;
    END IF;
  ELSIF v_authority = 'Hertsmere' THEN
    IF v_first IS NULL THEN
      v_rule := 'needs_date_check';
      v_operator := NULL;
      v_needs := true;
    ELSE
      v_age := EXTRACT(YEAR FROM age(p_today, v_first))::integer;
      IF v_age < 6 THEN
        v_rule := 'hertsmere_annual';
        v_operator := COALESCE((v_test + INTERVAL '12 months')::date, v_cert);
        v_needs := v_operator IS NULL;
      ELSIF v_grant IS NULL THEN
        v_rule := 'needs_rule_review';
        v_operator := NULL;
        v_needs := true;
      ELSE
        v_second := (v_grant + INTERVAL '6 months')::date;
        v_rule := 'hertsmere_6_months';
        IF v_test IS NOT NULL AND v_test >= v_second THEN
          v_operator := v_cert;
        ELSE
          v_operator := v_second;
          v_needs := v_test IS NULL;
        END IF;
      END IF;
    END IF;
  ELSIF v_authority = 'Castle Point' THEN
    IF v_first IS NULL THEN
      v_rule := 'needs_date_check';
      v_operator := NULL;
      v_needs := true;
    ELSE
      v_age := EXTRACT(YEAR FROM age(p_today, v_first))::integer;
      IF v_age <= 7 THEN
        v_rule := 'castle_point_annual';
        v_operator := COALESCE((v_test + INTERVAL '12 months')::date, v_cert);
      ELSIF v_age <= 10 THEN
        v_rule := 'castle_point_6_months';
        v_operator := CASE WHEN v_test IS NOT NULL THEN (v_test + INTERVAL '6 months')::date ELSE NULL END;
      ELSE
        v_rule := 'castle_point_4_months';
        v_operator := CASE WHEN v_test IS NOT NULL THEN (v_test + INTERVAL '4 months')::date ELSE NULL END;
      END IF;
      v_needs := v_operator IS NULL;
    END IF;
  ELSIF v_cert IS NULL THEN
    v_rule := 'needs_date_check';
    v_needs := true;
  END IF;

  authority := v_authority;
  rule := v_rule;
  test_date := v_test;
  certificate_expiry := v_cert;
  first_registration_date := v_first;
  operator_due := v_operator;
  exempt := v_exempt;
  needs_date_check := v_needs;
  compliance_due := CASE
    WHEN v_needs THEN NULL
    WHEN v_exempt THEN v_operator
    WHEN v_cert IS NOT NULL AND v_operator IS NOT NULL THEN LEAST(v_cert, v_operator)
    ELSE v_operator
  END;
  RETURN NEXT;
END;
$$;

CREATE OR REPLACE VIEW public.admin_vehicle_register_v1 AS
SELECT v.id AS vehicle_id,
    v.organization_id,
    v.driver_id,
    TRIM(BOTH FROM concat_ws(' '::text, d.first_name, d.last_name)) AS driver_name,
    v.make,
    v.model,
    v.license_plate AS registration_number,
    v.year,
    COALESCE(vr.colour, v.color_id) AS colour,
    COALESCE(vr.keeper_name, v5c_fields.fields ->> 'keeper_name'::text) AS keeper_name,
    COALESCE(vr.keeper_address, v5c_fields.fields ->> 'keeper_address'::text) AS keeper_address,
    avail.started_on AS start_date,
    avail.ceased_on AS vehicle_ceased_date,
    mot.file_url IS NOT NULL AS has_mot_copy,
    ins.file_url IS NOT NULL AS has_insurance_copy,
    v5c.file_url IS NOT NULL AS has_v5c_copy,
    phv.licence_number AS phv_licence_number,
    phv.issuing_authority AS phv_issuing_authority,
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
     LEFT JOIN LATERAL ( SELECT p.started_on,
            p.ceased_on
           FROM compliance_vehicle_availability_periods p
          WHERE p.vehicle_id = v.id
          ORDER BY p.started_on DESC
         LIMIT 1) avail ON true
     LEFT JOIN LATERAL ( SELECT vd.id,
            vd.licence_number,
            vd.issuing_authority,
            vd.expiry_date,
            vd.file_url
           FROM vehicle_documents vd
          WHERE vd.vehicle_id = v.id AND vd.document_type = 'phv_licence'::text
          ORDER BY vd.created_at DESC NULLS LAST
         LIMIT 1) phv ON true
     LEFT JOIN LATERAL ( SELECT vd.id,
            vd.expiry_date,
            vd.file_url
           FROM vehicle_documents vd
          WHERE vd.vehicle_id = v.id AND vd.document_type = 'insurance_certificate'::text
          ORDER BY vd.created_at DESC NULLS LAST
         LIMIT 1) ins ON true
     LEFT JOIN LATERAL ( SELECT vd.id,
            vd.expiry_date,
            vd.file_url
           FROM vehicle_documents vd
          WHERE vd.vehicle_id = v.id AND vd.document_type = 'mot_certificate'::text
          ORDER BY vd.created_at DESC NULLS LAST
         LIMIT 1) mot ON true
     LEFT JOIN LATERAL ( SELECT vd.id,
            vd.file_url
           FROM vehicle_documents vd
          WHERE vd.vehicle_id = v.id AND vd.document_type = 'v5c_logbook'::text
          ORDER BY vd.created_at DESC NULLS LAST
         LIMIT 1) v5c ON true
     LEFT JOIN document_field_sets phv_fields ON phv_fields.document_id = phv.id AND phv_fields.layer = 'admin_confirmed'::text
     LEFT JOIN document_field_sets ins_fields ON ins_fields.document_id = ins.id AND ins_fields.layer = 'admin_confirmed'::text
     LEFT JOIN document_field_sets mot_fields ON mot_fields.document_id = mot.id AND mot_fields.layer = 'admin_confirmed'::text
     LEFT JOIN document_field_sets v5c_fields ON v5c_fields.document_id = v5c.id AND v5c_fields.layer = 'admin_confirmed'::text
     LEFT JOIN LATERAL ( SELECT dd.issuing_authority
           FROM driver_documents dd
          WHERE dd.driver_id = d.id AND dd.document_type = 'pco_licence'::text
          ORDER BY dd.created_at DESC NULLS LAST
         LIMIT 1) pco ON true
     LEFT JOIN LATERAL admin_mot_operator_due(
       pco.issuing_authority,
       phv.issuing_authority,
       admin_best_document_field(mot.id, 'test_date'::text),
       COALESCE(mot.expiry_date::text, admin_best_document_field(mot.id, 'expiry_date'::text)),
       admin_best_document_field(v5c.id, 'first_registration_date'::text),
       admin_best_document_field(phv.id, 'grant_date'::text)
     ) mot_due(authority, rule, test_date, certificate_expiry, first_registration_date, operator_due, compliance_due, exempt, needs_date_check) ON true
     LEFT JOIN LATERAL ( SELECT x.verified_at,
            x.result,
            x.checked_by_name
           FROM licence_verifications x
          WHERE x.vehicle_id = v.id AND x.entity_type = 'vehicle_phv'::text
          ORDER BY x.verified_at DESC
         LIMIT 1) lv ON true
  WHERE v.deleted_at IS NULL AND d.deleted_at IS NULL;

CREATE OR REPLACE FUNCTION public.driver_job_eligibility(p_driver_id uuid, p_vehicle_id uuid DEFAULT NULL::uuid, p_leg_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  driver_row public.drivers%ROWTYPE;
  vehicle_row public.vehicles%ROWTYPE;
  reasons jsonb := '[]'::jsonb;
  blocking boolean := false;
  selected_vehicle_id uuid;
  as_of date := (now() AT TIME ZONE 'Europe/London')::date;
  scheduled_at timestamptz;
  passenger_count integer;
  duration_min numeric;
  leg_category text;
  leg_model text;
  dl public.driver_documents%ROWTYPE;
  identity_doc public.driver_documents%ROWTYPE;
  pco public.driver_documents%ROWTYPE;
  phv public.vehicle_documents%ROWTYPE;
  insurance public.vehicle_documents%ROWTYPE;
  mot public.vehicle_documents%ROWTYPE;
  v5c public.vehicle_documents%ROWTYPE;
  driver_authority text;
  vehicle_authority text;
  left_authority text;
  right_authority text;
  mot_due date;
  mot_exempt boolean := false;
  mot_needs_check boolean := false;
  mot_rule text;
  first_registration text;
  mot_test_date text;
  mot_grant_date text;
  mot_wrong boolean := false;
  currently_compliant boolean := true;
  pending_review boolean := false;
  invalid_failure boolean := false;
  account_status text;
  compliance_status text;
  job_eligibility text;
  live_can_receive_jobs boolean := false;
  conflict_count integer;
  photo_pending integer := 0;
  photo_ready boolean := false;
  mot_result text;
  insurance_hr text;
  alt jsonb;
  other_vehicle uuid;
BEGIN
  IF p_driver_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'blocking', true, 'reasons', jsonb_build_array(jsonb_build_object('code', 'DRIVER_REQUIRED', 'severity', 'block', 'message', 'A driver is required.')));
  END IF;

  SELECT * INTO driver_row FROM public.drivers WHERE id = p_driver_id AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'blocking', true, 'reasons', jsonb_build_array(jsonb_build_object('code', 'DRIVER_NOT_FOUND', 'severity', 'block', 'message', 'Driver account was not found.')));
  END IF;

  IF p_leg_id IS NOT NULL THEN
    SELECT bl.scheduled_at, b.passenger_count, bl.duration_min, bl.vehicle_category_id, bl.vehicle_model_id
      INTO scheduled_at, passenger_count, duration_min, leg_category, leg_model
    FROM public.booking_legs bl
    JOIN public.bookings b ON b.id = bl.booking_id
    WHERE bl.id = p_leg_id;
    IF scheduled_at IS NOT NULL THEN
      as_of := (scheduled_at AT TIME ZONE 'Europe/London')::date;
    END IF;
  END IF;

  account_status := public.admin_account_status_label(driver_row.status, driver_row.is_approved, driver_row.is_active);

  SELECT * INTO dl FROM public.driver_documents WHERE driver_id = p_driver_id AND document_type = 'driving_licence' AND file_url IS NOT NULL ORDER BY created_at DESC NULLS LAST LIMIT 1;
  SELECT * INTO identity_doc FROM public.driver_documents WHERE driver_id = p_driver_id AND document_type = 'proof_of_identity' AND file_url IS NOT NULL ORDER BY created_at DESC NULLS LAST LIMIT 1;
  SELECT * INTO pco FROM public.driver_documents WHERE driver_id = p_driver_id AND document_type = 'pco_licence' AND file_url IS NOT NULL ORDER BY created_at DESC NULLS LAST LIMIT 1;

  IF dl.id IS NULL THEN
    reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'DRIVING_LICENCE_MISSING', 'severity', 'block', 'message', 'Driving licence is missing.'));
    currently_compliant := false;
    invalid_failure := true;
  ELSE
    IF lower(coalesce(dl.status, '')) = 'pending' THEN
      pending_review := true;
      currently_compliant := false;
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'DRIVING_LICENCE_PENDING', 'severity', 'review', 'message', 'Driving licence is pending review.'));
    ELSIF lower(coalesce(dl.status, '')) <> 'approved' THEN
      currently_compliant := false;
      invalid_failure := true;
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'DRIVING_LICENCE_NOT_CURRENT', 'severity', 'block', 'message', 'Driving licence is not currently compliant.'));
    END IF;
    IF public.document_current_expiry(dl.id, dl.expiry_date) IS NOT NULL AND public.document_current_expiry(dl.id, dl.expiry_date) < as_of THEN
      currently_compliant := false;
      invalid_failure := true;
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'DRIVING_LICENCE_EXPIRED', 'severity', 'block', 'message', 'Driving licence is expired.'));
    END IF;
    IF public.document_is_wrong_document(dl.id) THEN
      currently_compliant := false;
      invalid_failure := true;
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'DRIVING_LICENCE_WRONG_DOCUMENT', 'severity', 'block', 'message', 'Driving licence classification does not match the uploaded document.'));
    ELSIF public.document_classification_needs_review(dl.id, 'driving_licence') THEN
      pending_review := true;
    END IF;
  END IF;

  IF pco.id IS NULL THEN
    reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'PCO_LICENCE_MISSING', 'severity', 'block', 'message', 'PCO licence is missing.'));
    currently_compliant := false;
    invalid_failure := true;
  ELSE
    IF lower(coalesce(pco.status, '')) = 'pending' THEN
      pending_review := true;
      currently_compliant := false;
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'PCO_LICENCE_PENDING', 'severity', 'review', 'message', 'PCO licence is pending review.'));
    ELSIF lower(coalesce(pco.status, '')) <> 'approved' THEN
      currently_compliant := false;
      invalid_failure := true;
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'PCO_LICENCE_NOT_CURRENT', 'severity', 'block', 'message', 'PCO licence is not currently compliant.'));
    END IF;
    IF public.document_current_expiry(pco.id, pco.expiry_date) IS NOT NULL AND public.document_current_expiry(pco.id, pco.expiry_date) < as_of THEN
      currently_compliant := false;
      invalid_failure := true;
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'PCO_LICENCE_EXPIRED', 'severity', 'block', 'message', 'PCO licence is expired.'));
    END IF;
    IF public.document_is_wrong_document(pco.id) THEN
      currently_compliant := false;
      invalid_failure := true;
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'PCO_LICENCE_WRONG_DOCUMENT', 'severity', 'block', 'message', 'PCO licence classification does not match the uploaded document.'));
    ELSIF public.document_classification_needs_review(pco.id, 'pco_licence') THEN
      pending_review := true;
    END IF;
    IF public.document_authority_conflict(pco.id, pco.issuing_authority) THEN
      currently_compliant := false;
      pending_review := true;
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'AUTHORITY_NEEDS_CHECK', 'severity', 'review', 'message', 'Driver or vehicle licensing authority evidence conflicts and must be verified.'));
    END IF;
  END IF;

  IF NOT (
    (dl.id IS NOT NULL AND lower(coalesce(dl.status, '')) = 'approved' AND (public.document_current_expiry(dl.id, dl.expiry_date) IS NULL OR public.document_current_expiry(dl.id, dl.expiry_date) >= as_of))
    OR (identity_doc.id IS NOT NULL AND lower(coalesce(identity_doc.status, '')) = 'approved' AND (public.document_current_expiry(identity_doc.id, identity_doc.expiry_date) IS NULL OR public.document_current_expiry(identity_doc.id, identity_doc.expiry_date) >= as_of))
  ) THEN
    reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'IDENTITY_UNSATISFIED', 'severity', 'block', 'message', 'Proof of identity is not satisfied by an approved UK photocard driving licence or a separate identity document.'));
    currently_compliant := false;
    invalid_failure := true;
  END IF;

  selected_vehicle_id := p_vehicle_id;
  IF selected_vehicle_id IS NULL THEN
    SELECT v.id INTO selected_vehicle_id
    FROM public.vehicles v
    WHERE v.driver_id = p_driver_id AND v.status = 'active' AND v.deleted_at IS NULL
    ORDER BY (
      SELECT count(*)
      FROM public.vehicle_documents vd
      WHERE vd.vehicle_id = v.id
        AND vd.file_url IS NOT NULL
        AND vd.document_type IN ('phv_licence', 'insurance_certificate', 'mot_certificate', 'v5c_logbook')
    ) DESC, v.updated_at DESC NULLS LAST
    LIMIT 1;
  END IF;

  IF selected_vehicle_id IS NULL THEN
    reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'NO_ACTIVE_VEHICLE', 'severity', 'block', 'message', 'Driver has no active vehicle.'));
    currently_compliant := false;
    invalid_failure := true;
  ELSE
    SELECT * INTO vehicle_row FROM public.vehicles WHERE id = selected_vehicle_id AND deleted_at IS NULL;
    IF NOT FOUND OR vehicle_row.driver_id IS DISTINCT FROM p_driver_id THEN
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'VEHICLE_NOT_ASSOCIATED', 'severity', 'block', 'message', 'Selected vehicle is not associated with this driver.'));
      currently_compliant := false;
      invalid_failure := true;
    ELSIF vehicle_row.status IS DISTINCT FROM 'active' THEN
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'VEHICLE_INACTIVE', 'severity', 'block', 'message', 'Selected vehicle is not active.'));
      currently_compliant := false;
      invalid_failure := true;
    END IF;
  END IF;

  IF selected_vehicle_id IS NOT NULL AND vehicle_row.id IS NOT NULL THEN
    SELECT * INTO phv FROM public.vehicle_documents WHERE vehicle_id = selected_vehicle_id AND document_type = 'phv_licence' AND file_url IS NOT NULL ORDER BY created_at DESC NULLS LAST LIMIT 1;
    SELECT * INTO insurance FROM public.vehicle_documents WHERE vehicle_id = selected_vehicle_id AND document_type = 'insurance_certificate' AND file_url IS NOT NULL ORDER BY created_at DESC NULLS LAST LIMIT 1;
    SELECT * INTO mot FROM public.vehicle_documents WHERE vehicle_id = selected_vehicle_id AND document_type = 'mot_certificate' AND file_url IS NOT NULL ORDER BY created_at DESC NULLS LAST LIMIT 1;
    SELECT * INTO v5c FROM public.vehicle_documents WHERE vehicle_id = selected_vehicle_id AND document_type = 'v5c_logbook' AND file_url IS NOT NULL ORDER BY created_at DESC NULLS LAST LIMIT 1;

    driver_authority := public.resolve_document_authority_v2(
      public.document_layer_field(pco.id, 'officially_verified', 'issuing_authority'),
      public.document_layer_field(pco.id, 'admin_confirmed', 'issuing_authority'),
      public.document_layer_field(pco.id, 'declared', 'issuing_authority'),
      pco.issuing_authority,
      NULL
    );
    vehicle_authority := public.resolve_document_authority_v2(
      public.document_layer_field(phv.id, 'officially_verified', 'issuing_authority'),
      public.document_layer_field(phv.id, 'admin_confirmed', 'issuing_authority'),
      public.document_layer_field(phv.id, 'declared', 'issuing_authority'),
      phv.issuing_authority,
      NULL
    );
    left_authority := public.normalize_licence_authority(driver_authority);
    right_authority := public.normalize_licence_authority(vehicle_authority);

    IF phv.id IS NULL THEN
      currently_compliant := false;
      invalid_failure := true;
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'PHV_LICENCE_MISSING', 'severity', 'block', 'message', 'Vehicle PHV licence is missing.'));
    ELSE
      IF lower(coalesce(phv.status, '')) = 'pending' THEN
        pending_review := true;
        currently_compliant := false;
      ELSIF lower(coalesce(phv.status, '')) <> 'approved' THEN
        currently_compliant := false;
        invalid_failure := true;
      END IF;
      IF public.document_current_expiry(phv.id, phv.expiry_date) IS NOT NULL AND public.document_current_expiry(phv.id, phv.expiry_date) < as_of THEN
        currently_compliant := false;
        invalid_failure := true;
        reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'PHV_LICENCE_EXPIRED', 'severity', 'block', 'message', 'Vehicle PHV licence is expired.'));
      END IF;
      IF public.document_is_wrong_document(phv.id) THEN
        currently_compliant := false;
        invalid_failure := true;
        reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'PHV_LICENCE_WRONG_DOCUMENT', 'severity', 'block', 'message', 'PHV licence classification does not match the uploaded document.'));
      ELSIF public.document_classification_needs_review(phv.id, 'phv_licence') THEN
        pending_review := true;
      END IF;
      IF public.document_authority_conflict(phv.id, phv.issuing_authority) THEN
        currently_compliant := false;
        pending_review := true;
        reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'AUTHORITY_NEEDS_CHECK', 'severity', 'review', 'message', 'Driver or vehicle licensing authority evidence conflicts and must be verified.'));
      END IF;
    END IF;

    IF insurance.id IS NULL THEN
      currently_compliant := false;
      invalid_failure := true;
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'INSURANCE_MISSING', 'severity', 'block', 'message', 'Insurance is missing.'));
    ELSE
      IF lower(coalesce(insurance.status, '')) = 'pending' THEN
        pending_review := true;
        currently_compliant := false;
      ELSIF lower(coalesce(insurance.status, '')) <> 'approved' THEN
        currently_compliant := false;
        invalid_failure := true;
      END IF;
      IF public.document_current_expiry(insurance.id, insurance.expiry_date) IS NOT NULL AND public.document_current_expiry(insurance.id, insurance.expiry_date) < as_of THEN
        currently_compliant := false;
        invalid_failure := true;
        reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'INSURANCE_EXPIRED', 'severity', 'block', 'message', 'Insurance is expired.'));
      END IF;
      IF public.document_is_wrong_document(insurance.id) THEN
        currently_compliant := false;
        invalid_failure := true;
        reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'INSURANCE_WRONG_DOCUMENT', 'severity', 'block', 'message', 'Insurance classification does not match the uploaded document.'));
      ELSIF public.document_classification_needs_review(insurance.id, 'insurance_certificate') THEN
        pending_review := true;
      END IF;
      insurance_hr := lower(btrim(coalesce(
        public.admin_best_document_field(insurance.id, 'hire_and_reward'),
        public.admin_best_document_field(insurance.id, 'permitted_use'),
        ''
      )));
      IF insurance_hr NOT IN ('yes', 'true', 'covered', 'hire and reward', 'hire & reward', 'hire_and_reward') THEN
        currently_compliant := false;
        pending_review := true;
        reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'INSURANCE_HIRE_AND_REWARD_UNCONFIRMED', 'severity', 'review', 'message', 'Hire and Reward cover is not confirmed on the insurance evidence.'));
      END IF;
    END IF;

    IF v5c.id IS NULL THEN
      currently_compliant := false;
      invalid_failure := true;
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'V5C_MISSING', 'severity', 'block', 'message', 'V5C logbook is missing.'));
    ELSE
      IF lower(coalesce(v5c.status, '')) = 'pending' THEN
        pending_review := true;
        currently_compliant := false;
      ELSIF lower(coalesce(v5c.status, '')) <> 'approved' THEN
        currently_compliant := false;
        invalid_failure := true;
      END IF;
      IF public.document_is_wrong_document(v5c.id) THEN
        currently_compliant := false;
        invalid_failure := true;
        reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'V5C_WRONG_DOCUMENT', 'severity', 'block', 'message', 'V5C classification does not match the uploaded document.'));
      ELSIF public.document_classification_needs_review(v5c.id, 'v5c_logbook') THEN
        pending_review := true;
      END IF;
    END IF;

    first_registration := public.resolve_operational_date(
      v5c.id,
      'first_registration_date',
      vehicle_row.first_registration_date::text
    );
    mot_wrong := mot.id IS NOT NULL AND public.document_is_wrong_document(mot.id);
    IF first_registration IS NULL AND mot.id IS NOT NULL AND NOT mot_wrong THEN
      first_registration := public.resolve_operational_date(mot.id, 'first_registration_date', NULL);
    END IF;
    mot_test_date := CASE
      WHEN mot.id IS NULL OR mot_wrong THEN NULL
      ELSE coalesce(
        public.resolve_operational_date(mot.id, 'test_date', NULL),
        public.resolve_operational_date(mot.id, 'mot_test_date', NULL)
      )
    END;
    mot_grant_date := public.resolve_operational_date(phv.id, 'grant_date', NULL);

    SELECT mot_calc.compliance_due, mot_calc.exempt, mot_calc.needs_date_check, mot_calc.rule
      INTO mot_due, mot_exempt, mot_needs_check, mot_rule
    FROM public.admin_mot_operator_due(
      driver_authority,
      vehicle_authority,
      mot_test_date,
      CASE WHEN mot_wrong THEN NULL ELSE public.document_current_expiry(mot.id, mot.expiry_date)::text END,
      first_registration,
      mot_grant_date,
      as_of
    ) mot_calc;

    IF mot_exempt IS TRUE THEN
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'MOT_EXEMPT', 'severity', 'info', 'message', 'MOT currently not required. Exemption is confirmed from the applicable authority rule and first registration date.'));
      IF mot_wrong THEN
        reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'MOT_SLOT_IRRELEVANT', 'severity', 'info', 'message', 'The file in the MOT slot is not an MOT certificate and remains in the audit trail. It does not block eligibility while the exemption is confirmed.'));
      END IF;
    ELSIF mot.id IS NULL THEN
      IF public.normalize_licence_authority(coalesce(driver_authority, vehicle_authority)) = 'TfL' AND public.admin_iso_date(first_registration) IS NULL THEN
        currently_compliant := false;
        pending_review := true;
        reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'MOT_NEEDS_DATE_CHECK', 'severity', 'review', 'message', 'The MOT operator due date cannot be calculated. First registration date is missing.'));
      ELSE
        currently_compliant := false;
        invalid_failure := true;
        reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'MOT_MISSING', 'severity', 'block', 'message', 'MOT certificate is missing.'));
      END IF;
    ELSE
      IF lower(coalesce(mot.status, '')) = 'pending' THEN
        pending_review := true;
        currently_compliant := false;
        reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'MOT_PENDING', 'severity', 'review', 'message', 'MOT certificate is pending review.'));
      ELSIF lower(coalesce(mot.status, '')) <> 'approved' THEN
        currently_compliant := false;
        invalid_failure := true;
        reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'MOT_NOT_CURRENT', 'severity', 'block', 'message', 'MOT certificate is not currently compliant.'));
      END IF;
      IF mot_wrong THEN
        currently_compliant := false;
        invalid_failure := true;
        reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'MOT_WRONG_DOCUMENT', 'severity', 'block', 'message', 'MOT certificate classification does not match the uploaded document.'));
      ELSE
        IF public.document_classification_needs_review(mot.id, 'mot_certificate') THEN
          pending_review := true;
        END IF;
        mot_result := upper(btrim(coalesce(public.admin_best_document_field(mot.id, 'test_result'), '')));
        IF mot_result IN ('FAIL', 'FAILED') THEN
          currently_compliant := false;
          invalid_failure := true;
          reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'MOT_FAILED', 'severity', 'block', 'message', 'The MOT result is a fail.'));
        ELSIF mot_result NOT IN ('PASS', 'PASSED') THEN
          currently_compliant := false;
          pending_review := true;
          reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'MOT_RESULT_UNKNOWN', 'severity', 'review', 'message', 'The MOT result is not a confirmed pass.'));
        END IF;
        IF mot_rule = 'needs_rule_review' THEN
          currently_compliant := false;
          pending_review := true;
          reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'MOT_NEEDS_RULE_REVIEW', 'severity', 'review', 'message', 'The MOT rule cannot be applied until the current licence grant date is confirmed. Issue date and start date are not treated as grant date.'));
        ELSIF mot_needs_check IS TRUE THEN
          currently_compliant := false;
          pending_review := true;
          reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'MOT_NEEDS_DATE_CHECK', 'severity', 'review', 'message', 'The MOT operator due date cannot be calculated.'));
        ELSIF mot_due IS NOT NULL AND mot_due < as_of THEN
          currently_compliant := false;
          invalid_failure := true;
          reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'MOT_OPERATOR_DUE_EXPIRED', 'severity', 'block', 'message', 'Operator MOT due date has passed.'));
        END IF;
      END IF;
    END IF;

    IF left_authority NOT IN ('missing', 'unclear') AND right_authority NOT IN ('missing', 'unclear') AND left_authority IS DISTINCT FROM right_authority THEN
      currently_compliant := false;
      invalid_failure := true;
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'AUTHORITY_MISMATCH', 'severity', 'block', 'message', 'Driver and vehicle licensing authorities do not match after normalisation.'));
    ELSIF (pco.id IS NOT NULL OR phv.id IS NOT NULL) AND (left_authority IN ('missing', 'unclear') OR right_authority IN ('missing', 'unclear') OR driver_authority IS NULL OR vehicle_authority IS NULL) THEN
      currently_compliant := false;
      pending_review := true;
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'AUTHORITY_NEEDS_CHECK', 'severity', 'review', 'message', 'Driver or vehicle licensing authority could not be normalised and must be verified.'));
    END IF;

    IF vehicle_row.year IS NOT NULL AND NOT public.vehicle_year_is_accepted(vehicle_row.year, as_of) THEN
      currently_compliant := false;
      invalid_failure := true;
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'VEHICLE_YEAR_POLICY', 'severity', 'block', 'message', 'Vehicle year is outside the accepted age policy.'));
    END IF;

    SELECT count(*) INTO photo_pending
    FROM public.vehicle_documents
    WHERE vehicle_id = selected_vehicle_id
      AND file_url IS NOT NULL
      AND lower(coalesce(status, '')) = 'pending'
      AND document_type IN (
        'vehicle_photo_exterior_front',
        'vehicle_photo_exterior_rear',
        'vehicle_photo_interior_front',
        'vehicle_photo_interior_rear'
      );
    IF photo_pending > 0 OR (driver_row.profile_photo_status = 'pending' AND driver_row.profile_photo_url IS NOT NULL) THEN
      pending_review := true;
    END IF;

    SELECT
      EXISTS (
        SELECT 1 FROM public.vehicle_documents vd
        WHERE vd.vehicle_id = selected_vehicle_id AND vd.file_url IS NOT NULL
          AND vd.document_type = 'vehicle_photo_exterior_front' AND lower(coalesce(vd.status, '')) = 'approved'
      )
      AND EXISTS (
        SELECT 1 FROM public.vehicle_documents vd
        WHERE vd.vehicle_id = selected_vehicle_id AND vd.file_url IS NOT NULL
          AND vd.document_type = 'vehicle_photo_exterior_rear' AND lower(coalesce(vd.status, '')) = 'approved'
      )
      AND EXISTS (
        SELECT 1 FROM public.vehicle_documents vd
        WHERE vd.vehicle_id = selected_vehicle_id AND vd.file_url IS NOT NULL
          AND vd.document_type = 'vehicle_photo_interior_front' AND lower(coalesce(vd.status, '')) = 'approved'
      )
      AND EXISTS (
        SELECT 1 FROM public.vehicle_documents vd
        WHERE vd.vehicle_id = selected_vehicle_id AND vd.file_url IS NOT NULL
          AND vd.document_type = 'vehicle_photo_interior_rear' AND lower(coalesce(vd.status, '')) = 'approved'
      )
    INTO photo_ready;

    IF driver_row.profile_photo_url IS NULL OR coalesce(driver_row.profile_photo_status, '') <> 'approved' THEN
      pending_review := true;
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'PROFILE_PHOTO_UNAPPROVED', 'severity', 'review', 'message', 'The profile photograph is not approved.'));
    END IF;
    IF photo_ready IS NOT TRUE THEN
      pending_review := true;
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'VEHICLE_PHOTOS_UNAPPROVED', 'severity', 'review', 'message', 'The four mandatory vehicle photographs are not approved.'));
    END IF;

    IF passenger_count IS NOT NULL AND vehicle_row.max_passengers IS NOT NULL AND passenger_count > vehicle_row.max_passengers THEN
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'CAPACITY_EXCEEDED', 'severity', 'block', 'message', 'Selected vehicle does not have enough passenger capacity.'));
      blocking := true;
    END IF;

    IF p_leg_id IS NOT NULL AND NOT public.driver_vehicle_matches_booking(leg_model, leg_category, vehicle_row.model_id, vehicle_row.category_id) THEN
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'VEHICLE_BOOKING_MISMATCH', 'severity', 'block', 'message', 'Selected vehicle does not match the booking model or category.'));
      blocking := true;
    END IF;
  END IF;

  IF p_leg_id IS NOT NULL AND scheduled_at IS NOT NULL THEN
    SELECT count(*) INTO conflict_count
    FROM public.booking_legs other
    WHERE other.assigned_driver_id = p_driver_id
      AND other.id IS DISTINCT FROM p_leg_id
      AND other.deleted_at IS NULL
      AND other.status::text NOT IN ('COMPLETED', 'CANCELLED')
      AND other.scheduled_at IS NOT NULL
      AND tstzrange(other.scheduled_at, other.scheduled_at + make_interval(mins => greatest(coalesce(other.duration_min, 60), 30)::integer), '[)')
          && tstzrange(scheduled_at, scheduled_at + make_interval(mins => greatest(coalesce(duration_min, 60), 30)::integer), '[)');
    IF conflict_count > 0 THEN
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'BOOKING_CONFLICT', 'severity', 'block', 'message', 'Driver already has a conflicting booking.'));
      blocking := true;
    END IF;
  END IF;

  IF currently_compliant AND NOT pending_review THEN
    compliance_status := 'Compliant';
  ELSIF invalid_failure THEN
    compliance_status := 'Non-Compliant';
  ELSIF pending_review THEN
    compliance_status := 'Needs Review';
  ELSE
    compliance_status := 'Non-Compliant';
  END IF;

  IF account_status = 'Approved / Active' AND currently_compliant AND photo_ready AND coalesce(driver_row.profile_photo_status, '') = 'approved' AND NOT pending_review THEN
    job_eligibility := 'Ready';
  ELSIF account_status = 'Approved / Active' THEN
    job_eligibility := 'Restricted';
  ELSE
    job_eligibility := 'Not Eligible';
    blocking := true;
  END IF;

  IF job_eligibility IS DISTINCT FROM 'Ready' THEN
    blocking := true;
  END IF;

  SELECT coalesce(can_receive_jobs, false) INTO live_can_receive_jobs
  FROM public.driver_compliance_v3
  WHERE driver_id = p_driver_id;

  IF p_vehicle_id IS NULL AND job_eligibility IS DISTINCT FROM 'Ready' THEN
    FOR other_vehicle IN
      SELECT v.id
      FROM public.vehicles v
      WHERE v.driver_id = p_driver_id AND v.status = 'active' AND v.deleted_at IS NULL
        AND v.id IS DISTINCT FROM selected_vehicle_id
    LOOP
      alt := public.driver_job_eligibility(p_driver_id, other_vehicle, p_leg_id);
      IF coalesce((alt ->> 'ok')::boolean, false) THEN
        RETURN alt;
      END IF;
    END LOOP;
  END IF;

  RETURN jsonb_build_object(
    'ok', job_eligibility = 'Ready' AND NOT blocking,
    'blocking', blocking OR job_eligibility IS DISTINCT FROM 'Ready',
    'driver_id', p_driver_id,
    'vehicle_id', selected_vehicle_id,
    'leg_id', p_leg_id,
    'as_of', as_of,
    'account_status', account_status,
    'compliance_status', compliance_status,
    'job_eligibility', job_eligibility,
    'currently_compliant', currently_compliant,
    'pending_review', pending_review,
    'invalid_failure', invalid_failure,
    'live_can_receive_jobs', live_can_receive_jobs,
    'enforcement_enabled', true,
    'live_eligibility_uses_legacy_rules', false,
    'driver_authority', driver_authority,
    'vehicle_authority', vehicle_authority,
    'mot_rule', mot_rule,
    'mot_exempt', mot_exempt,
    'reasons', reasons
  );
END;
$function$;


GRANT EXECUTE ON FUNCTION public.driver_job_eligibility(uuid, uuid, uuid) TO authenticated, service_role;
GRANT SELECT ON public.admin_vehicle_register_v1 TO authenticated, service_role;
NOTIFY pgrst, 'reload schema';
