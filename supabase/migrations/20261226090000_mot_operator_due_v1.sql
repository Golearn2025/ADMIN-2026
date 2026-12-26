-- MOT operator due dates. Additive view/function change only.
-- Does not change Driver App, booking eligibility, GPS, or storage buckets.

CREATE OR REPLACE FUNCTION public.admin_best_document_field(p_document_id uuid, p_key text)
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    NULLIF(confirmed.fields ->> p_key, ''),
    NULLIF(declared.fields ->> p_key, ''),
    NULLIF(extracted.fields ->> p_key, '')
  )
  FROM (SELECT p_document_id AS document_id) src
  LEFT JOIN public.document_field_sets confirmed
    ON confirmed.document_id = src.document_id AND confirmed.layer = 'admin_confirmed'
  LEFT JOIN public.document_field_sets declared
    ON declared.document_id = src.document_id AND declared.layer = 'declared'
  LEFT JOIN public.document_field_sets extracted
    ON extracted.document_id = src.document_id AND extracted.layer = 'ocr_extracted';
$$;

CREATE OR REPLACE FUNCTION public.admin_driver_authority_bucket(p_driver text, p_vehicle text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN public.admin_licence_authority_bucket(p_driver) = 'TfL'
      OR public.admin_licence_authority_bucket(p_vehicle) = 'TfL' THEN 'TfL'
    WHEN public.admin_licence_authority_bucket(p_driver) = 'Hertsmere'
      OR public.admin_licence_authority_bucket(p_vehicle) = 'Hertsmere' THEN 'Hertsmere'
    WHEN public.admin_licence_authority_bucket(p_driver) = 'Castle Point'
      OR public.admin_licence_authority_bucket(p_vehicle) = 'Castle Point' THEN 'Castle Point'
    WHEN public.admin_licence_authority_bucket(p_driver) = 'Other'
      OR public.admin_licence_authority_bucket(p_vehicle) = 'Other' THEN 'Other'
    WHEN public.admin_licence_authority_bucket(p_driver) = 'missing'
      AND public.admin_licence_authority_bucket(p_vehicle) = 'missing' THEN 'missing'
    ELSE 'unclear'
  END;
$$;

CREATE OR REPLACE FUNCTION public.admin_iso_date(p_value text)
RETURNS date
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_value ~ '^\d{4}-\d{2}-\d{2}' THEN left(p_value, 10)::date
    ELSE NULL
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
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  v_authority text := public.admin_driver_authority_bucket(p_driver_authority, p_vehicle_authority);
  v_test date := public.admin_iso_date(p_test_date);
  v_cert date := public.admin_iso_date(p_certificate_expiry);
  v_first date := public.admin_iso_date(p_first_registration);
  v_rule text := 'certificate_annual';
  v_operator date := v_cert;
  v_exempt boolean := false;
  v_needs boolean := false;
  v_age integer;
  v_exempt_until date;
BEGIN
  IF v_authority = 'TfL' THEN
    v_exempt_until := CASE WHEN v_first IS NOT NULL THEN (v_first + INTERVAL '12 months')::date ELSE NULL END;
    IF v_exempt_until IS NOT NULL AND p_today < v_exempt_until THEN
      v_rule := 'tfl_new_exempt';
      v_operator := v_exempt_until;
      v_exempt := true;
    ELSIF v_test IS NOT NULL THEN
      v_rule := 'tfl_6_months';
      v_operator := (v_test + INTERVAL '6 months')::date;
    ELSE
      v_rule := 'needs_date_check';
      v_operator := NULL;
      v_needs := true;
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
      ELSE
        v_rule := 'hertsmere_6_months';
        v_operator := CASE WHEN v_test IS NOT NULL THEN (v_test + INTERVAL '6 months')::date ELSE NULL END;
      END IF;
      v_needs := v_operator IS NULL;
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

CREATE OR REPLACE VIEW public.admin_vehicle_register_v1
WITH (security_invoker = true) AS
SELECT
  v.id AS vehicle_id,
  v.organization_id,
  v.driver_id,
  trim(concat_ws(' ', d.first_name, d.last_name)) AS driver_name,
  v.make,
  v.model,
  v.license_plate AS registration_number,
  v.year,
  COALESCE(vr.colour, v.color_id::text) AS colour,
  COALESCE(vr.keeper_name, v5c_fields.fields->>'keeper_name') AS keeper_name,
  COALESCE(vr.keeper_address, v5c_fields.fields->>'keeper_address') AS keeper_address,
  avail.started_on AS start_date,
  avail.ceased_on AS vehicle_ceased_date,
  (mot.file_url IS NOT NULL) AS has_mot_copy,
  (ins.file_url IS NOT NULL) AS has_insurance_copy,
  (v5c.file_url IS NOT NULL) AS has_v5c_copy,
  phv.licence_number AS phv_licence_number,
  phv.issuing_authority AS phv_issuing_authority,
  phv.expiry_date AS phv_licence_expiry,
  phv_fields.fields->>'issue_date' AS phv_issue_date,
  COALESCE(ins_fields.fields->>'policy_number', ins_fields.fields->>'certificate_number') AS insurance_number,
  ins_fields.fields->>'insurance_provider' AS insurance_provider,
  ins_fields.fields->>'policy_start_date' AS insurance_start_date,
  ins.expiry_date AS insurance_expiry,
  ins_fields.fields->>'hire_and_reward' AS hire_and_reward,
  ins_fields.fields->>'covered_driver_names' AS covered_drivers,
  ins_fields.fields->>'covered_vehicle_registrations' AS covered_vehicles,
  mot_fields.fields->>'mot_test_number' AS mot_certificate_number,
  COALESCE(mot_due.test_date::text, mot_fields.fields->>'test_date') AS mot_test_date,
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
FROM public.vehicles v
JOIN public.drivers d ON d.id = v.driver_id
LEFT JOIN public.compliance_vehicle_register vr ON vr.vehicle_id = v.id
LEFT JOIN LATERAL (
  SELECT started_on, ceased_on
  FROM public.compliance_vehicle_availability_periods p
  WHERE p.vehicle_id = v.id
  ORDER BY p.started_on DESC
  LIMIT 1
) avail ON true
LEFT JOIN LATERAL (
  SELECT vd.id, vd.licence_number, vd.issuing_authority, vd.expiry_date, vd.file_url
  FROM public.vehicle_documents vd
  WHERE vd.vehicle_id = v.id AND vd.document_type = 'phv_licence'
  ORDER BY vd.created_at DESC NULLS LAST
  LIMIT 1
) phv ON true
LEFT JOIN LATERAL (
  SELECT vd.id, vd.expiry_date, vd.file_url
  FROM public.vehicle_documents vd
  WHERE vd.vehicle_id = v.id AND vd.document_type = 'insurance_certificate'
  ORDER BY vd.created_at DESC NULLS LAST
  LIMIT 1
) ins ON true
LEFT JOIN LATERAL (
  SELECT vd.id, vd.expiry_date, vd.file_url
  FROM public.vehicle_documents vd
  WHERE vd.vehicle_id = v.id AND vd.document_type = 'mot_certificate'
  ORDER BY vd.created_at DESC NULLS LAST
  LIMIT 1
) mot ON true
LEFT JOIN LATERAL (
  SELECT vd.id, vd.file_url
  FROM public.vehicle_documents vd
  WHERE vd.vehicle_id = v.id AND vd.document_type = 'v5c_logbook'
  ORDER BY vd.created_at DESC NULLS LAST
  LIMIT 1
) v5c ON true
LEFT JOIN public.document_field_sets phv_fields
  ON phv_fields.document_id = phv.id AND phv_fields.layer = 'admin_confirmed'
LEFT JOIN public.document_field_sets ins_fields
  ON ins_fields.document_id = ins.id AND ins_fields.layer = 'admin_confirmed'
LEFT JOIN public.document_field_sets mot_fields
  ON mot_fields.document_id = mot.id AND mot_fields.layer = 'admin_confirmed'
LEFT JOIN public.document_field_sets v5c_fields
  ON v5c_fields.document_id = v5c.id AND v5c_fields.layer = 'admin_confirmed'
LEFT JOIN LATERAL (
  SELECT issuing_authority
  FROM public.driver_documents dd
  WHERE dd.driver_id = d.id AND dd.document_type = 'pco_licence'
  ORDER BY dd.created_at DESC NULLS LAST
  LIMIT 1
) pco ON true
LEFT JOIN LATERAL public.admin_mot_operator_due(
  pco.issuing_authority,
  phv.issuing_authority,
  public.admin_best_document_field(mot.id, 'test_date'),
  COALESCE(mot.expiry_date::text, public.admin_best_document_field(mot.id, 'expiry_date')),
  public.admin_best_document_field(v5c.id, 'first_registration_date')
) mot_due ON true
LEFT JOIN LATERAL (
  SELECT verified_at, result, checked_by_name
  FROM public.licence_verifications x
  WHERE x.vehicle_id = v.id AND x.entity_type = 'vehicle_phv'
  ORDER BY x.verified_at DESC
  LIMIT 1
) lv ON true
WHERE v.deleted_at IS NULL
  AND d.deleted_at IS NULL;

CREATE OR REPLACE VIEW public.admin_licence_verification_v1
WITH (security_invoker = true) AS
SELECT
  d.organization_id,
  d.id AS driver_id,
  NULL::uuid AS vehicle_id,
  trim(concat_ws(' ', d.first_name, d.last_name)) AS subject_name,
  'driver_phv'::text AS entity_type,
  pco.licence_number,
  pco.issuing_authority,
  pco.expiry_date,
  lv.result AS last_result,
  lv.verified_at AS last_verified_at,
  lv.checked_by_name,
  CASE
    WHEN pco.licence_number IS NULL THEN 'missing_number'
    WHEN pco.expiry_date IS NOT NULL AND pco.expiry_date < (timezone('Europe/London', now()))::date THEN 'expired'
    WHEN lv.result IS NULL OR lv.result = 'not_checked' THEN 'verification_required'
    ELSE 'ok'
  END AS verification_state,
  NULL::date AS mot_test_date,
  NULL::date AS mot_certificate_expiry,
  NULL::date AS mot_operator_due,
  NULL::text AS mot_rule
FROM public.drivers d
LEFT JOIN LATERAL (
  SELECT licence_number, issuing_authority, expiry_date
  FROM public.driver_documents dd
  WHERE dd.driver_id = d.id AND dd.document_type = 'pco_licence'
  ORDER BY dd.created_at DESC NULLS LAST
  LIMIT 1
) pco ON true
LEFT JOIN LATERAL (
  SELECT result, verified_at, checked_by_name
  FROM public.licence_verifications v
  WHERE v.driver_id = d.id AND v.entity_type = 'driver_phv'
  ORDER BY v.verified_at DESC
  LIMIT 1
) lv ON true
WHERE d.deleted_at IS NULL

UNION ALL

SELECT
  v.organization_id,
  v.driver_id,
  v.id AS vehicle_id,
  v.license_plate AS subject_name,
  'vehicle_phv'::text AS entity_type,
  phv.licence_number,
  phv.issuing_authority,
  phv.expiry_date,
  lv.result,
  lv.verified_at,
  lv.checked_by_name,
  CASE
    WHEN phv.licence_number IS NULL THEN 'missing_number'
    WHEN phv.expiry_date IS NOT NULL AND phv.expiry_date < (timezone('Europe/London', now()))::date THEN 'expired'
    WHEN lv.result IS NULL OR lv.result = 'not_checked' THEN 'verification_required'
    ELSE 'ok'
  END,
  NULL::date,
  NULL::date,
  NULL::date,
  NULL::text
FROM public.vehicles v
JOIN public.drivers d ON d.id = v.driver_id
LEFT JOIN LATERAL (
  SELECT licence_number, issuing_authority, expiry_date
  FROM public.vehicle_documents vd
  WHERE vd.vehicle_id = v.id AND vd.document_type = 'phv_licence'
  ORDER BY vd.created_at DESC NULLS LAST
  LIMIT 1
) phv ON true
LEFT JOIN LATERAL (
  SELECT result, verified_at, checked_by_name
  FROM public.licence_verifications x
  WHERE x.vehicle_id = v.id AND x.entity_type = 'vehicle_phv'
  ORDER BY x.verified_at DESC
  LIMIT 1
) lv ON true
WHERE v.deleted_at IS NULL AND d.deleted_at IS NULL

UNION ALL

SELECT
  d.organization_id,
  d.id,
  NULL::uuid,
  trim(concat_ws(' ', d.first_name, d.last_name)),
  'dvla'::text,
  dl.licence_number,
  'DVLA'::text,
  dl.expiry_date,
  lv.result,
  lv.verified_at,
  lv.checked_by_name,
  CASE
    WHEN dl.licence_number IS NULL THEN 'missing_number'
    WHEN dl.expiry_date IS NOT NULL AND dl.expiry_date < (timezone('Europe/London', now()))::date THEN 'expired'
    WHEN lv.result IS NULL OR lv.result = 'not_checked' THEN 'verification_required'
    ELSE 'ok'
  END,
  NULL::date,
  NULL::date,
  NULL::date,
  NULL::text
FROM public.drivers d
LEFT JOIN LATERAL (
  SELECT licence_number, expiry_date
  FROM public.driver_documents dd
  WHERE dd.driver_id = d.id AND dd.document_type = 'driving_licence'
  ORDER BY dd.created_at DESC NULLS LAST
  LIMIT 1
) dl ON true
LEFT JOIN LATERAL (
  SELECT result, verified_at, checked_by_name
  FROM public.licence_verifications v
  WHERE v.driver_id = d.id AND v.entity_type = 'dvla'
  ORDER BY v.verified_at DESC
  LIMIT 1
) lv ON true
WHERE d.deleted_at IS NULL

UNION ALL

SELECT
  v.organization_id,
  v.driver_id,
  v.id,
  v.license_plate,
  'mot'::text,
  mot.licence_number,
  'DVSA'::text,
  mot_due.compliance_due,
  lv.result,
  lv.verified_at,
  lv.checked_by_name,
  CASE
    WHEN mot_due.exempt THEN 'exempt'
    WHEN mot.file_url IS NULL THEN 'missing_number'
    WHEN mot_due.needs_date_check THEN 'needs_date_check'
    WHEN mot_due.compliance_due IS NOT NULL AND mot_due.compliance_due < (timezone('Europe/London', now()))::date THEN 'expired'
    WHEN lv.result IS NULL OR lv.result = 'not_checked' THEN 'verification_required'
    ELSE 'ok'
  END,
  mot_due.test_date,
  mot_due.certificate_expiry,
  mot_due.operator_due,
  mot_due.rule
FROM public.vehicles v
JOIN public.drivers d ON d.id = v.driver_id
LEFT JOIN LATERAL (
  SELECT id, licence_number, expiry_date, file_url
  FROM public.vehicle_documents vd
  WHERE vd.vehicle_id = v.id AND vd.document_type = 'mot_certificate'
  ORDER BY vd.created_at DESC NULLS LAST
  LIMIT 1
) mot ON true
LEFT JOIN LATERAL (
  SELECT issuing_authority
  FROM public.vehicle_documents vd
  WHERE vd.vehicle_id = v.id AND vd.document_type = 'phv_licence'
  ORDER BY vd.created_at DESC NULLS LAST
  LIMIT 1
) phv ON true
LEFT JOIN LATERAL (
  SELECT id
  FROM public.vehicle_documents vd
  WHERE vd.vehicle_id = v.id AND vd.document_type = 'v5c_logbook'
  ORDER BY vd.created_at DESC NULLS LAST
  LIMIT 1
) v5c ON true
LEFT JOIN LATERAL (
  SELECT issuing_authority
  FROM public.driver_documents dd
  WHERE dd.driver_id = d.id AND dd.document_type = 'pco_licence'
  ORDER BY dd.created_at DESC NULLS LAST
  LIMIT 1
) pco ON true
LEFT JOIN LATERAL public.admin_mot_operator_due(
  pco.issuing_authority,
  phv.issuing_authority,
  public.admin_best_document_field(mot.id, 'test_date'),
  COALESCE(mot.expiry_date::text, public.admin_best_document_field(mot.id, 'expiry_date')),
  public.admin_best_document_field(v5c.id, 'first_registration_date')
) mot_due ON true
LEFT JOIN LATERAL (
  SELECT result, verified_at, checked_by_name
  FROM public.licence_verifications x
  WHERE x.vehicle_id = v.id AND x.entity_type = 'mot'
  ORDER BY x.verified_at DESC
  LIMIT 1
) lv ON true
WHERE v.deleted_at IS NULL AND d.deleted_at IS NULL

UNION ALL

SELECT
  v.organization_id,
  v.driver_id,
  v.id,
  v.license_plate,
  'insurance'::text,
  ins.licence_number,
  NULL::text,
  ins.expiry_date,
  lv.result,
  lv.verified_at,
  lv.checked_by_name,
  CASE
    WHEN ins.file_url IS NULL THEN 'missing_number'
    WHEN ins.expiry_date IS NOT NULL AND ins.expiry_date < (timezone('Europe/London', now()))::date THEN 'expired'
    WHEN lv.result IS NULL OR lv.result = 'not_checked' THEN 'verification_required'
    ELSE 'ok'
  END,
  NULL::date,
  NULL::date,
  NULL::date,
  NULL::text
FROM public.vehicles v
JOIN public.drivers d ON d.id = v.driver_id
LEFT JOIN LATERAL (
  SELECT licence_number, expiry_date, file_url
  FROM public.vehicle_documents vd
  WHERE vd.vehicle_id = v.id AND vd.document_type = 'insurance_certificate'
  ORDER BY vd.created_at DESC NULLS LAST
  LIMIT 1
) ins ON true
LEFT JOIN LATERAL (
  SELECT result, verified_at, checked_by_name
  FROM public.licence_verifications x
  WHERE x.vehicle_id = v.id AND x.entity_type = 'insurance'
  ORDER BY x.verified_at DESC
  LIMIT 1
) lv ON true
WHERE v.deleted_at IS NULL AND d.deleted_at IS NULL;

CREATE OR REPLACE VIEW public.admin_document_extraction_v1
WITH (security_invoker = true) AS
WITH docs AS (
  SELECT
    dd.id AS document_id,
    dd.driver_id,
    NULL::uuid AS vehicle_id,
    d.organization_id,
    trim(concat_ws(' ', d.first_name, d.last_name)) AS driver_name,
    'driver_document'::text AS entity_type,
    dd.document_type,
    dd.status,
    dd.file_url,
    dd.mime_type,
    dd.expiry_date,
    dd.licence_number,
    dd.issuing_authority
  FROM public.driver_documents dd
  JOIN public.drivers d ON d.id = dd.driver_id
  WHERE d.deleted_at IS NULL
    AND dd.file_url IS NOT NULL
    AND dd.document_type IN ('driving_licence', 'pco_licence')

  UNION ALL

  SELECT
    vd.id AS document_id,
    v.driver_id,
    vd.vehicle_id,
    d.organization_id,
    trim(concat_ws(' ', d.first_name, d.last_name)) AS driver_name,
    'vehicle_document'::text AS entity_type,
    vd.document_type,
    vd.status,
    vd.file_url,
    vd.mime_type,
    vd.expiry_date,
    vd.licence_number,
    vd.issuing_authority
  FROM public.vehicle_documents vd
  JOIN public.vehicles v ON v.id = vd.vehicle_id
  JOIN public.drivers d ON d.id = v.driver_id
  WHERE d.deleted_at IS NULL
    AND v.deleted_at IS NULL
    AND vd.file_url IS NOT NULL
    AND vd.document_type IN (
      'phv_licence',
      'insurance_certificate',
      'mot_certificate',
      'v5c_logbook'
    )
)
SELECT
  docs.document_id,
  docs.driver_id,
  docs.vehicle_id,
  docs.organization_id,
  docs.driver_name,
  docs.entity_type,
  docs.document_type,
  docs.status,
  docs.file_url,
  docs.mime_type,
  COALESCE(
    NULLIF(declared.fields ->> 'expiry_date', ''),
    docs.expiry_date::text
  ) AS declared_expiry,
  CASE
    WHEN docs.document_type = 'mot_certificate' AND mot_due.exempt THEN 'valid'
    WHEN docs.document_type = 'mot_certificate' AND mot_due.needs_date_check THEN 'missing'
    WHEN docs.status = 'expired' THEN 'expired'
    WHEN COALESCE(
      CASE WHEN docs.document_type = 'mot_certificate' THEN mot_due.compliance_due::text END,
      NULLIF(declared.fields ->> 'expiry_date', ''),
      docs.expiry_date::text
    ) IS NULL THEN 'missing'
    WHEN COALESCE(
      CASE WHEN docs.document_type = 'mot_certificate' THEN mot_due.compliance_due::text END,
      NULLIF(declared.fields ->> 'expiry_date', ''),
      docs.expiry_date::text
    )::date < (timezone('Europe/London', now()))::date THEN 'expired'
    WHEN COALESCE(
      CASE WHEN docs.document_type = 'mot_certificate' THEN mot_due.compliance_due::text END,
      NULLIF(declared.fields ->> 'expiry_date', ''),
      docs.expiry_date::text
    )::date <= ((timezone('Europe/London', now()))::date + 30) THEN 'expiring'
    ELSE 'valid'
  END AS expiry_state,
  (confirmed.confirmed_at IS NOT NULL) AS admin_confirmed,
  NULLIF(extracted.fields ->> '_ocr_confidence', '')::numeric AS ocr_confidence,
  COALESCE(declared.fields, '{}'::jsonb)
    || jsonb_strip_nulls(
      jsonb_build_object(
        'licence_number', COALESCE(declared.fields ->> 'licence_number', docs.licence_number),
        'issuing_authority', COALESCE(declared.fields ->> 'issuing_authority', docs.issuing_authority),
        'expiry_date', COALESCE(declared.fields ->> 'expiry_date', docs.expiry_date::text)
      )
    ) AS declared_fields,
  COALESCE(extracted.fields, '{}'::jsonb) AS extracted_fields,
  public.admin_document_extracted_count(extracted.fields) AS extracted_count,
  public.admin_document_mismatch_count(
    COALESCE(declared.fields, '{}'::jsonb)
      || jsonb_strip_nulls(
        jsonb_build_object(
          'licence_number', COALESCE(declared.fields ->> 'licence_number', docs.licence_number),
          'issuing_authority', COALESCE(declared.fields ->> 'issuing_authority', docs.issuing_authority),
          'expiry_date', COALESCE(declared.fields ->> 'expiry_date', docs.expiry_date::text)
        )
      ),
    extracted.fields
  ) AS mismatch_count,
  mot_due.test_date::text AS mot_test_date,
  mot_due.certificate_expiry::text AS mot_certificate_expiry,
  mot_due.operator_due::text AS mot_operator_due,
  mot_due.compliance_due::text AS mot_compliance_due,
  mot_due.rule AS mot_rule
FROM docs
LEFT JOIN public.document_field_sets declared
  ON declared.document_id = docs.document_id
 AND declared.layer = 'declared'
LEFT JOIN public.document_field_sets extracted
  ON extracted.document_id = docs.document_id
 AND extracted.layer = 'ocr_extracted'
LEFT JOIN public.document_field_sets confirmed
  ON confirmed.document_id = docs.document_id
 AND confirmed.layer = 'admin_confirmed'
LEFT JOIN LATERAL (
  SELECT issuing_authority
  FROM public.driver_documents dd
  WHERE dd.driver_id = docs.driver_id AND dd.document_type = 'pco_licence'
  ORDER BY dd.created_at DESC NULLS LAST
  LIMIT 1
) pco ON docs.document_type = 'mot_certificate'
LEFT JOIN LATERAL (
  SELECT issuing_authority
  FROM public.vehicle_documents vd
  WHERE vd.vehicle_id = docs.vehicle_id AND vd.document_type = 'phv_licence'
  ORDER BY vd.created_at DESC NULLS LAST
  LIMIT 1
) phv ON docs.document_type = 'mot_certificate'
LEFT JOIN LATERAL (
  SELECT id
  FROM public.vehicle_documents vd
  WHERE vd.vehicle_id = docs.vehicle_id AND vd.document_type = 'v5c_logbook'
  ORDER BY vd.created_at DESC NULLS LAST
  LIMIT 1
) v5c ON docs.document_type = 'mot_certificate'
LEFT JOIN LATERAL public.admin_mot_operator_due(
  pco.issuing_authority,
  phv.issuing_authority,
  COALESCE(public.admin_best_document_field(docs.document_id, 'test_date'), NULLIF(declared.fields ->> 'test_date', '')),
  COALESCE(docs.expiry_date::text, NULLIF(declared.fields ->> 'expiry_date', ''), public.admin_best_document_field(docs.document_id, 'expiry_date')),
  public.admin_best_document_field(v5c.id, 'first_registration_date')
) mot_due ON docs.document_type = 'mot_certificate';

CREATE OR REPLACE VIEW public.admin_compliance_overview_v1
WITH (security_invoker = true) AS
SELECT
  d.organization_id,
  count(*) FILTER (WHERE d.deleted_at IS NULL) AS drivers,
  count(*) FILTER (WHERE d.deleted_at IS NULL AND c.can_receive_jobs) AS ready_drivers,
  count(*) FILTER (WHERE d.deleted_at IS NULL AND c.compliance_status = 'expired') AS expired_drivers,
  (
    SELECT count(*) FROM public.ops_cases oc
    WHERE oc.organization_id = d.organization_id
      AND oc.case_kind IN ('complaint', 'compliment')
      AND oc.status NOT IN ('Resolved', 'Closed')
  ) AS open_complaints,
  (
    SELECT count(*) FROM public.ops_cases oc
    WHERE oc.organization_id = d.organization_id
      AND oc.case_kind IN ('lost_item', 'found_item')
      AND oc.status NOT IN ('Returned', 'Disposed', 'Unclaimed')
  ) AS open_lost_found,
  (
    SELECT count(*) FROM public.ops_cases oc
    WHERE oc.organization_id = d.organization_id
      AND oc.case_kind = 'incident'
      AND oc.status NOT IN ('Resolved', 'Closed')
  ) AS open_incidents,
  (
    SELECT count(*) FROM public.admin_licence_verification_v1 v
    WHERE v.organization_id = d.organization_id
      AND v.verification_state NOT IN ('ok', 'exempt')
  ) AS verification_open
FROM public.drivers d
LEFT JOIN public.driver_compliance_v3 c ON c.driver_id = d.id
GROUP BY d.organization_id;

REVOKE ALL ON FUNCTION public.admin_best_document_field(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_driver_authority_bucket(text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_iso_date(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_mot_operator_due(text, text, text, text, text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_best_document_field(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_driver_authority_bucket(text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_iso_date(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_mot_operator_due(text, text, text, text, text, date) TO authenticated, service_role;
GRANT SELECT ON public.admin_vehicle_register_v1 TO authenticated, service_role;
GRANT SELECT ON public.admin_licence_verification_v1 TO authenticated, service_role;
REVOKE ALL ON TABLE public.admin_document_extraction_v1 FROM PUBLIC, anon;
GRANT SELECT ON public.admin_document_extraction_v1 TO authenticated, service_role;
GRANT SELECT ON public.admin_compliance_overview_v1 TO authenticated, service_role;
