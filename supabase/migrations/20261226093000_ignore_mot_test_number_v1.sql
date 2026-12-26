-- MOT compliance uses dates, not the MOT test number.
-- Ignore stored MOT numbers in extraction counts and mismatches.
-- Additive only. Does not change Driver App views, eligibility, GPS, or storage buckets.

CREATE OR REPLACE FUNCTION public.admin_document_extracted_count(extracted jsonb)
RETURNS integer
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE((
    SELECT count(*)::integer
    FROM jsonb_each_text(COALESCE(extracted, '{}'::jsonb)) AS item(key, value)
    WHERE item.key NOT LIKE '\_%' ESCAPE '\'
      AND item.key <> 'mot_test_number'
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
  ), 0);
$$;

REVOKE ALL ON FUNCTION public.admin_document_extracted_count(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_document_extracted_count(jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_document_mismatch_count(jsonb, jsonb) TO authenticated, service_role;
