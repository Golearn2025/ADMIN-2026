-- Phase 6F Release Candidate. Local preparation only.
-- Do not apply to production without owner authorisation.
-- Separates legal Compliance Status from commercial photographs.
-- Tightens RPC identity, booking lifecycle safety and audit.
-- Function signatures stay the same for the installed Driver App.
-- Rollback: supabase/migrations/rollback/20270101140000_phase6f_rc_ssot_lifecycle_rpc_rollback.sql

CREATE OR REPLACE FUNCTION public.normalize_licence_authority(p_value text)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
AS $function$
DECLARE
  raw text := btrim(coalesce(p_value, ''));
BEGIN
  IF raw = '' THEN
    RETURN 'missing';
  END IF;
  IF raw ~* '\mtfl\M'
    OR raw ~* 'transport for london'
    OR raw ~* 'mayor of london'
    OR raw ~* '\mfor london\M'
    OR raw ~* 'licensed driver on the tfl'
    OR raw ~* 'private hire vehicles are not permitted'
    OR raw ~* 'holder is entitled to car+y out private hire'
    OR raw ~* 'licensee with the provisions of the private hire'
    OR raw ~* 'this licence authorises the vehic'
    OR raw ~* 'licensed london'
  THEN
    RETURN 'TfL';
  END IF;
  IF raw ~* 'hertsmere' THEN
    RETURN 'Hertsmere';
  END IF;
  IF raw ~* 'castle point' THEN
    RETURN 'Castle Point';
  END IF;
  IF raw ~* 'surrey heath' THEN
    RETURN 'Surrey Heath';
  END IF;
  IF raw ~* 'reigate(\s+and\s+banstead)?' THEN
    RETURN 'Reigate and Banstead';
  END IF;
  IF raw ~* '^other$' THEN
    RETURN 'Other';
  END IF;
  IF length(raw) <= 40
    AND raw ~* '\m(council|borough|district|licensing|authority)\M'
    AND raw ~ '^[A-Za-z][A-Za-z .''-]+$'
    AND raw !~* '\m(the|this|please|licence|vehicle|holder|note|following|further|important)\M'
  THEN
    RETURN 'Other';
  END IF;
  RETURN 'unclear';
END;
$function$;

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
  v_scheduled_at timestamptz;
  passenger_count integer;
  v_duration_min numeric;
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
  caller_driver uuid;
BEGIN
  IF coalesce(auth.role(), '') = 'authenticated' THEN
    SELECT id INTO caller_driver
    FROM public.drivers
    WHERE auth_user_id = auth.uid()
      AND deleted_at IS NULL
    LIMIT 1;
    IF caller_driver IS NULL OR caller_driver IS DISTINCT FROM p_driver_id THEN
      RETURN jsonb_build_object(
        'ok', false,
        'blocking', true,
        'reasons', jsonb_build_array(jsonb_build_object('code', 'FORBIDDEN', 'severity', 'block', 'message', 'Driver eligibility can only be read for the authenticated driver.'))
      );
    END IF;
  END IF;

  IF p_driver_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'blocking', true, 'reasons', jsonb_build_array(jsonb_build_object('code', 'DRIVER_REQUIRED', 'severity', 'block', 'message', 'A driver is required.')));
  END IF;

  SELECT * INTO driver_row FROM public.drivers WHERE id = p_driver_id AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'blocking', true, 'reasons', jsonb_build_array(jsonb_build_object('code', 'DRIVER_NOT_FOUND', 'severity', 'block', 'message', 'Driver account was not found.')));
  END IF;

  IF p_leg_id IS NOT NULL THEN
    SELECT bl.scheduled_at, b.passenger_count, bl.duration_min, bl.vehicle_category_id, bl.vehicle_model_id
      INTO v_scheduled_at, passenger_count, v_duration_min, leg_category, leg_model
    FROM public.booking_legs bl
    JOIN public.bookings b ON b.id = bl.booking_id
    WHERE bl.id = p_leg_id;
    IF v_scheduled_at IS NOT NULL THEN
      as_of := (v_scheduled_at AT TIME ZONE 'Europe/London')::date;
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
    -- Photograph review is a commercial standard, not a legal Compliance Status change.
    IF photo_pending > 0 OR (driver_row.profile_photo_status = 'pending' AND driver_row.profile_photo_url IS NOT NULL) THEN
      NULL;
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
      reasons := reasons || jsonb_build_array(jsonb_build_object('code', 'PROFILE_PHOTO_UNAPPROVED', 'severity', 'review', 'message', 'The profile photograph is not approved.'));
    END IF;
    IF photo_ready IS NOT TRUE THEN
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

  IF p_leg_id IS NOT NULL AND v_scheduled_at IS NOT NULL THEN
    SELECT count(*) INTO conflict_count
    FROM public.booking_legs other
    WHERE other.assigned_driver_id = p_driver_id
      AND other.id IS DISTINCT FROM p_leg_id
      AND other.deleted_at IS NULL
      AND other.status::text NOT IN ('COMPLETED', 'CANCELLED')
      AND other.scheduled_at IS NOT NULL
      AND tstzrange(other.scheduled_at, other.scheduled_at + make_interval(mins => greatest(coalesce(other.duration_min, 60), 30)::integer), '[)')
          && tstzrange(v_scheduled_at, v_scheduled_at + make_interval(mins => greatest(coalesce(v_duration_min, 60), 30)::integer), '[)');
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
    'commercial_standards_ready', photo_ready AND coalesce(driver_row.profile_photo_status, '') = 'approved',
    'legal_compliance_status', compliance_status,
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


CREATE TABLE IF NOT EXISTS public.job_eligibility_incidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_leg_id uuid NOT NULL,
  driver_id uuid,
  vehicle_id uuid,
  attempted_status text,
  trip_phase text NOT NULL,
  legal_blocker boolean NOT NULL DEFAULT false,
  commercial_blocker boolean NOT NULL DEFAULT false,
  reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
  resolution text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.job_eligibility_incidents ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.job_eligibility_incidents FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.job_eligibility_incidents TO service_role;

CREATE OR REPLACE FUNCTION public.job_eligibility_has_legal_blocker(p_eligibility jsonb)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(coalesce(p_eligibility -> 'reasons', '[]'::jsonb)) reason
    WHERE coalesce(reason ->> 'severity', '') IS DISTINCT FROM 'info'
      AND upper(coalesce(reason ->> 'code', '')) NOT LIKE '%PHOTO%'
      AND upper(coalesce(reason ->> 'code', '')) NOT LIKE '%ASSESSMENT%'
      AND lower(coalesce(reason ->> 'message', '')) NOT LIKE '%photograph%'
      AND lower(coalesce(reason ->> 'message', '')) NOT LIKE '%profile photo%'
      AND lower(coalesce(reason ->> 'message', '')) NOT LIKE '%assessment%'
      AND lower(coalesce(reason ->> 'message', '')) NOT LIKE '%official driving licence%'
      AND lower(coalesce(reason ->> 'message', '')) NOT LIKE '%currently not required%'
  );
$$;

CREATE OR REPLACE FUNCTION public.job_eligibility_has_commercial_blocker(p_eligibility jsonb)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(coalesce(p_eligibility -> 'reasons', '[]'::jsonb)) reason
    WHERE upper(coalesce(reason ->> 'code', '')) LIKE '%PHOTO%'
       OR lower(coalesce(reason ->> 'message', '')) LIKE '%photograph%'
       OR lower(coalesce(reason ->> 'message', '')) LIKE '%profile photo%'
  );
$$;

CREATE OR REPLACE FUNCTION public.record_job_eligibility_incident(
  p_leg_id uuid,
  p_driver_id uuid,
  p_vehicle_id uuid,
  p_status text,
  p_phase text,
  p_eligibility jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.job_eligibility_incidents (
    booking_leg_id, driver_id, vehicle_id, attempted_status, trip_phase,
    legal_blocker, commercial_blocker, reasons, resolution
  ) VALUES (
    p_leg_id,
    p_driver_id,
    p_vehicle_id,
    p_status,
    p_phase,
    public.job_eligibility_has_legal_blocker(p_eligibility),
    public.job_eligibility_has_commercial_blocker(p_eligibility),
    coalesce(p_eligibility -> 'reasons', '[]'::jsonb),
    CASE
      WHEN p_phase = 'passenger_onboard' AND public.job_eligibility_has_legal_blocker(p_eligibility)
        THEN 'Dispatch escalation required. Continuation is not automatically authorised.'
      WHEN public.job_eligibility_has_legal_blocker(p_eligibility)
        THEN 'Trip start blocked pending legal remediation or reassignment.'
      ELSE 'Commercial or administrative follow-up required.'
    END
  );

  INSERT INTO public.audit_logs (action, entity_type, entity_id, new_value)
  VALUES (
    'job_eligibility_incident',
    'booking_leg',
    p_leg_id::text,
    jsonb_build_object(
      'driver_id', p_driver_id,
      'vehicle_id', p_vehicle_id,
      'attempted_status', p_status,
      'trip_phase', p_phase,
      'eligibility', p_eligibility
    )
  );
END;
$function$;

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
  jwt_role text := coalesce(auth.role(), '');
  driver_org uuid;
  leg_org uuid;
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
  ELSIF jwt_role IN ('service_role') AND p_driver_id IS NOT NULL THEN
    driver_id := p_driver_id;
  ELSE
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Authenticated driver identity is required'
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

  SELECT organization_id INTO driver_org FROM drivers WHERE id = driver_id;
  SELECT organization_id INTO leg_org FROM booking_legs WHERE id = p_leg_id;
  IF driver_org IS DISTINCT FROM leg_org THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Job not available for acceptance'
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
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    v_already_assigned UUID;
    v_auth_driver UUID;
    eligibility jsonb;
    jwt_role text := coalesce(auth.role(), '');
    driver_org uuid;
    leg_org uuid;
BEGIN
    SELECT id INTO v_auth_driver
    FROM drivers
    WHERE auth_user_id = auth.uid()
      AND deleted_at IS NULL
    LIMIT 1;

    IF v_auth_driver IS NOT NULL AND v_auth_driver IS DISTINCT FROM p_driver_id THEN
        RETURN FALSE;
    END IF;
    IF v_auth_driver IS NULL AND jwt_role IS DISTINCT FROM 'service_role' THEN
        RETURN FALSE;
    END IF;

    SELECT organization_id INTO driver_org FROM drivers WHERE id = p_driver_id;
    SELECT organization_id INTO leg_org FROM booking_legs WHERE id = p_booking_leg_id;
    IF driver_org IS DISTINCT FROM leg_org THEN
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

    eligibility := public.driver_job_eligibility(p_driver_id, p_vehicle_id, p_booking_leg_id);
    IF coalesce((eligibility ->> 'ok')::boolean, false) IS NOT TRUE THEN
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
 SET search_path TO 'public'
AS $function$
DECLARE
  job_data JSONB;
  driver_id UUID;
  vehicle_id UUID;
  current_status text;
  eligibility jsonb;
  valid_statuses TEXT[] := ARRAY['EN_ROUTE', 'ARRIVED', 'STARTED', 'ONBOARD', 'IN_PROGRESS', 'COMPLETED'];
BEGIN
  SELECT id INTO driver_id
  FROM drivers
  WHERE auth_user_id = auth.uid()
    AND is_active = true
    AND deleted_at IS NULL;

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

  SELECT assigned_vehicle_id, status::text
    INTO vehicle_id, current_status
  FROM booking_legs
  WHERE id = p_leg_id
    AND assigned_driver_id = driver_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Job not assigned to this driver'
    );
  END IF;

  eligibility := public.driver_job_eligibility(driver_id, vehicle_id, p_leg_id);

  IF current_status IN ('ONBOARD', 'IN_PROGRESS') THEN
    IF coalesce((eligibility ->> 'ok')::boolean, false) IS NOT TRUE THEN
      PERFORM public.record_job_eligibility_incident(
        p_leg_id, driver_id, vehicle_id, p_status, 'passenger_onboard', eligibility
      );
    END IF;
  ELSIF p_status IN ('EN_ROUTE', 'STARTED', 'ARRIVED', 'ONBOARD') THEN
    IF public.job_eligibility_has_legal_blocker(eligibility) THEN
      PERFORM public.record_job_eligibility_incident(
        p_leg_id, driver_id, vehicle_id, p_status, 'pre_pickup', eligibility
      );
      RETURN jsonb_build_object(
        'success', false,
        'error', coalesce(eligibility -> 'reasons' -> 0 ->> 'message', 'A legal blocker prevents starting this trip'),
        'escalate_dispatch', true
      );
    END IF;
    IF coalesce((eligibility ->> 'ok')::boolean, false) IS NOT TRUE THEN
      PERFORM public.record_job_eligibility_incident(
        p_leg_id, driver_id, vehicle_id, p_status, 'pre_pickup', eligibility
      );
      RETURN jsonb_build_object(
        'success', false,
        'error', coalesce(eligibility -> 'reasons' -> 0 ->> 'message', 'Driver is not eligible to start this job'),
        'escalate_dispatch', true
      );
    END IF;
  ELSIF p_status = 'COMPLETED' AND coalesce((eligibility ->> 'ok')::boolean, false) IS NOT TRUE THEN
    PERFORM public.record_job_eligibility_incident(
      p_leg_id, driver_id, vehicle_id, p_status, 'completed', eligibility
    );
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

REVOKE ALL ON FUNCTION public.driver_accept_job(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.driver_accept_job(uuid, uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.driver_update_job_status(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.driver_job_eligibility(uuid, uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.job_eligibility_has_legal_blocker(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.job_eligibility_has_commercial_blocker(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.record_job_eligibility_incident(uuid, uuid, uuid, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.driver_accept_job(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.driver_accept_job(uuid, uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.driver_update_job_status(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.driver_job_eligibility(uuid, uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.job_eligibility_has_legal_blocker(jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.job_eligibility_has_commercial_blocker(jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.record_job_eligibility_incident(uuid, uuid, uuid, text, text, jsonb) TO service_role;

NOTIFY pgrst, 'reload schema';
