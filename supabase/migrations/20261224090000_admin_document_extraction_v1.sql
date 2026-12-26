-- Document extraction list SSOT. Additive view only.
-- Does not change Driver App views, eligibility, GPS, or storage buckets.

CREATE OR REPLACE FUNCTION public.admin_document_extracted_count(extracted jsonb)
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE((
    SELECT count(*)::integer
    FROM jsonb_each_text(COALESCE(extracted, '{}'::jsonb)) AS item(key, value)
    WHERE item.key NOT LIKE '\_%' ESCAPE '\'
      AND nullif(btrim(item.value), '') IS NOT NULL
  ), 0);
$$;

CREATE OR REPLACE FUNCTION public.admin_document_mismatch_count(declared jsonb, extracted jsonb)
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
      AND nullif(btrim(extracted_item.value), '') IS NOT NULL
      AND nullif(btrim(declared_item.value), '') IS NOT NULL
      AND upper(regexp_replace(btrim(extracted_item.value), '\s+', ' ', 'g'))
        IS DISTINCT FROM
        upper(regexp_replace(btrim(declared_item.value), '\s+', ' ', 'g'))
  ), 0);
$$;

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
    WHEN docs.status = 'expired' THEN 'expired'
    WHEN COALESCE(NULLIF(declared.fields ->> 'expiry_date', ''), docs.expiry_date::text) IS NULL THEN 'missing'
    WHEN COALESCE(NULLIF(declared.fields ->> 'expiry_date', ''), docs.expiry_date::text)::date < CURRENT_DATE THEN 'expired'
    WHEN COALESCE(NULLIF(declared.fields ->> 'expiry_date', ''), docs.expiry_date::text)::date <= (CURRENT_DATE + 30) THEN 'expiring'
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
  ) AS mismatch_count
FROM docs
LEFT JOIN public.document_field_sets declared
  ON declared.document_id = docs.document_id
 AND declared.layer = 'declared'
LEFT JOIN public.document_field_sets extracted
  ON extracted.document_id = docs.document_id
 AND extracted.layer = 'ocr_extracted'
LEFT JOIN public.document_field_sets confirmed
  ON confirmed.document_id = docs.document_id
 AND confirmed.layer = 'admin_confirmed';

REVOKE ALL ON FUNCTION public.admin_document_extracted_count(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_document_mismatch_count(jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_document_extracted_count(jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_document_mismatch_count(jsonb, jsonb) TO authenticated, service_role;

REVOKE ALL ON TABLE public.admin_document_extraction_v1 FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.admin_document_extraction_v1 TO authenticated, service_role;
