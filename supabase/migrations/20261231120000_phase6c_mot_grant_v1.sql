-- Phase 6C MOT grant-date and exemption evidence.
-- Additive functions only. Does not change live accept, offers, dispatch, OCR rows, or document approvals.
-- Enforcement remains off. Live job receiving still uses legacy rules.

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
    WHEN v_exempt THEN v_operator
    WHEN v_cert IS NOT NULL AND v_operator IS NOT NULL THEN LEAST(v_cert, v_operator)
    ELSE COALESCE(v_operator, v_cert)
  END;
  RETURN NEXT;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_mot_operator_due(
  p_driver_authority text,
  p_vehicle_authority text,
  p_test_date text,
  p_certificate_expiry text,
  p_first_registration text,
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
LANGUAGE sql
STABLE
AS $$
  SELECT *
  FROM public.admin_mot_operator_due(
    p_driver_authority,
    p_vehicle_authority,
    p_test_date,
    p_certificate_expiry,
    p_first_registration,
    NULL::text,
    p_today
  );
$$;

GRANT EXECUTE ON FUNCTION public.admin_mot_operator_due(text, text, text, text, text, date) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_mot_operator_due(text, text, text, text, text, text, date) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.resolve_operational_field(
  p_document_id uuid,
  p_key text,
  p_table text
)
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    public.document_layer_field(p_document_id, 'officially_verified', p_key),
    public.document_layer_field(p_document_id, 'admin_confirmed', p_key),
    public.document_layer_field(p_document_id, 'declared', p_key),
    NULLIF(btrim(p_table), ''),
    public.document_layer_field(p_document_id, 'ocr_extracted', p_key)
  );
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
    public.admin_iso_date(p_table)::text,
    public.admin_iso_date(public.document_layer_field(p_document_id, 'ocr_extracted', p_key))::text
  );
$$;

CREATE OR REPLACE FUNCTION public.resolve_document_authority_v2(
  p_official text,
  p_confirmed text,
  p_declared text,
  p_table text,
  p_ocr text
)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(
    public.named_licence_authority(p_official),
    public.named_licence_authority(p_confirmed),
    public.named_licence_authority(p_declared),
    public.named_licence_authority(p_table),
    public.named_licence_authority(p_ocr)
  );
$$;

CREATE OR REPLACE FUNCTION public.resolve_document_authority(
  p_ocr text,
  p_table text,
  p_declared text,
  p_confirmed text
)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT public.resolve_document_authority_v2(NULL, p_confirmed, p_declared, p_table, p_ocr);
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
    p_table_expiry,
    public.admin_iso_date(public.document_layer_field(p_document_id, 'ocr_extracted', 'expiry_date'))
  );
$$;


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
      public.document_layer_field(pco.id, 'ocr_extracted', 'issuing_authority')
    );
    vehicle_authority := public.resolve_document_authority_v2(
      public.document_layer_field(phv.id, 'officially_verified', 'issuing_authority'),
      public.document_layer_field(phv.id, 'admin_confirmed', 'issuing_authority'),
      public.document_layer_field(phv.id, 'declared', 'issuing_authority'),
      phv.issuing_authority,
      public.document_layer_field(phv.id, 'ocr_extracted', 'issuing_authority')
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

  IF account_status = 'Approved / Active' AND currently_compliant THEN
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
    'enforcement_enabled', false,
    'live_eligibility_uses_legacy_rules', true,
    'driver_authority', driver_authority,
    'vehicle_authority', vehicle_authority,
    'mot_rule', mot_rule,
    'mot_exempt', mot_exempt,
    'reasons', reasons
  );
END;
$function$;

GRANT EXECUTE ON FUNCTION public.resolve_operational_field(uuid, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.resolve_operational_date(uuid, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.resolve_document_authority_v2(text, text, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.resolve_document_authority(text, text, text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.document_current_expiry(uuid, date) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.driver_job_eligibility(uuid, uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.document_classification_needs_review(p_document_id uuid, p_document_type text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  classified text := btrim(coalesce(public.document_layer_field(p_document_id, 'ocr_extracted', '_classified_as'), ''));
  extraction text := upper(btrim(coalesce(public.document_layer_field(p_document_id, 'ocr_extracted', '_extraction_status'), '')));
  mismatch boolean := lower(coalesce(public.document_layer_field(p_document_id, 'ocr_extracted', '_classification_mismatch'), '')) = 'true';
BEGIN
  IF p_document_type NOT IN ('driving_licence', 'pco_licence', 'phv_licence', 'insurance_certificate', 'mot_certificate', 'v5c_logbook', 'bank_statement') THEN
    RETURN false;
  END IF;
  IF extraction = 'WRONG_DOCUMENT' THEN
    RETURN true;
  END IF;
  IF classified = '' OR classified = 'unknown' THEN
    RETURN mismatch;
  END IF;
  IF classified = p_document_type THEN
    RETURN mismatch;
  END IF;
  IF p_document_type = 'insurance_certificate' AND classified = 'insurance_schedule' THEN
    RETURN false;
  END IF;
  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.document_classification_needs_review(uuid, text) TO authenticated, service_role;

COMMENT ON FUNCTION public.driver_job_eligibility(uuid, uuid, uuid) IS
  'Phase 6C central job eligibility. MOT exemption uses first registration. TfL second MOT uses grant date. Enforcement remains off. Live dispatch still uses legacy rules.';

NOTIFY pgrst, 'reload schema';
