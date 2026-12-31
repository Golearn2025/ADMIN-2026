-- Phase 6E MOT operator deadline display and register alignment.
-- PREPARED ONLY. Do not apply until impact, compatibility and rollback are reviewed.
-- Does not change live accept, offers, dispatch, OCR rows, document approvals or enforcement.
-- Rollback: restore admin_mot_operator_due compliance_due COALESCE and the previous
-- admin_vehicle_register_v1 5-argument MOT call from 20261231120000 / current production view.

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
