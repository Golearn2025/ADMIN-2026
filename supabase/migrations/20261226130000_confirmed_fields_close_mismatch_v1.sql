-- After a human saves or confirms a field, that value is the working record.
-- OCR stays in extracted history. Open mismatches ignore fields the operator already confirmed.
-- A new file clears the previous confirmation so the replacement is reviewed again.

CREATE OR REPLACE FUNCTION public.admin_document_open_mismatch_count(
  declared jsonb,
  extracted jsonb,
  confirmed jsonb
)
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE((
    SELECT count(*)::integer
    FROM jsonb_each_text(COALESCE(extracted, '{}'::jsonb)) AS extracted_item(key, value)
    JOIN jsonb_each_text(COALESCE(declared, '{}'::jsonb)) AS declared_item(key, value)
      ON declared_item.key = extracted_item.key
    WHERE extracted_item.key NOT LIKE '\_%' ESCAPE '\'
      AND extracted_item.key <> 'mot_test_number'
      AND nullif(btrim(extracted_item.value), '') IS NOT NULL
      AND nullif(btrim(declared_item.value), '') IS NOT NULL
      AND CASE
        WHEN extracted_item.key = 'issuing_authority' THEN
          public.admin_licence_authority_bucket(extracted_item.value) NOT IN ('missing', 'unclear')
          AND NOT (
            (
              public.admin_licence_authority_bucket(declared_item.value)
                = public.admin_licence_authority_bucket(extracted_item.value)
              AND public.admin_licence_authority_bucket(extracted_item.value)
                IN ('TfL', 'Hertsmere', 'Castle Point')
            )
            OR upper(regexp_replace(btrim(extracted_item.value), '\s+', ' ', 'g'))
              = upper(regexp_replace(btrim(declared_item.value), '\s+', ' ', 'g'))
          )
        ELSE
          upper(regexp_replace(btrim(extracted_item.value), '\s+', ' ', 'g'))
            IS DISTINCT FROM
            upper(regexp_replace(btrim(declared_item.value), '\s+', ' ', 'g'))
      END
      AND (
        nullif(btrim(COALESCE(confirmed, '{}'::jsonb) ->> extracted_item.key), '') IS NULL
        OR upper(regexp_replace(btrim(COALESCE(confirmed, '{}'::jsonb) ->> extracted_item.key), '\s+', ' ', 'g'))
          IS DISTINCT FROM
          upper(regexp_replace(btrim(declared_item.value), '\s+', ' ', 'g'))
      )
  ), 0);
$$;

REVOKE ALL ON FUNCTION public.admin_document_open_mismatch_count(jsonb, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_document_open_mismatch_count(jsonb, jsonb, jsonb) TO authenticated, service_role;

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
  public.admin_document_open_mismatch_count(
    COALESCE(declared.fields, '{}'::jsonb)
      || jsonb_strip_nulls(
        jsonb_build_object(
          'licence_number', COALESCE(declared.fields ->> 'licence_number', docs.licence_number),
          'issuing_authority', COALESCE(declared.fields ->> 'issuing_authority', docs.issuing_authority),
          'expiry_date', COALESCE(declared.fields ->> 'expiry_date', docs.expiry_date::text)
        )
      ),
    extracted.fields,
    confirmed.fields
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

REVOKE ALL ON TABLE public.admin_document_extraction_v1 FROM PUBLIC, anon;
GRANT SELECT ON public.admin_document_extraction_v1 TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.enqueue_document_auto_review()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_driver_id uuid;
  v_vehicle_id uuid;
  v_org uuid;
  v_entity text;
BEGIN
  IF NEW.file_url IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.file_url IS NOT DISTINCT FROM OLD.file_url THEN
    RETURN NEW;
  END IF;

  DELETE FROM public.document_field_sets
  WHERE document_id = NEW.id
    AND layer = 'admin_confirmed';

  IF TG_TABLE_NAME = 'driver_documents' THEN
    v_entity := 'driver_document';
    v_driver_id := NEW.driver_id;
    v_vehicle_id := NULL;
    SELECT d.organization_id INTO v_org
    FROM public.drivers d
    WHERE d.id = NEW.driver_id;
  ELSE
    v_entity := 'vehicle_document';
    v_vehicle_id := NEW.vehicle_id;
    SELECT v.driver_id, v.organization_id
      INTO v_driver_id, v_org
    FROM public.vehicles v
    WHERE v.id = NEW.vehicle_id;
  END IF;

  IF v_driver_id IS NULL OR v_org IS NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.document_auto_review_jobs (
    organization_id,
    driver_id,
    vehicle_id,
    document_id,
    entity_type,
    document_type,
    file_url,
    status,
    reason,
    attempts,
    updated_at,
    finished_at
  )
  VALUES (
    v_org,
    v_driver_id,
    v_vehicle_id,
    NEW.id,
    v_entity,
    NEW.document_type,
    NEW.file_url,
    'queued',
    NULL,
    0,
    now(),
    NULL
  )
  ON CONFLICT (entity_type, document_id) DO UPDATE
  SET
    organization_id = EXCLUDED.organization_id,
    driver_id = EXCLUDED.driver_id,
    vehicle_id = EXCLUDED.vehicle_id,
    document_type = EXCLUDED.document_type,
    file_url = EXCLUDED.file_url,
    status = 'queued',
    reason = NULL,
    attempts = 0,
    updated_at = now(),
    finished_at = NULL;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_document_auto_review() FROM PUBLIC, anon;
