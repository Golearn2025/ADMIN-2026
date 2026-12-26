-- Compare issuing authority as TfL / council, not raw OCR boilerplate.
-- Additive only. Does not change Driver App views, eligibility, GPS, or storage buckets.

CREATE OR REPLACE FUNCTION public.admin_licence_authority_bucket(value text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  raw text := btrim(COALESCE(value, ''));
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
  THEN
    RETURN 'TfL';
  END IF;

  IF raw ~* 'hertsmere' THEN
    RETURN 'Hertsmere';
  END IF;

  IF raw ~* 'castle point' THEN
    RETURN 'Castle Point';
  END IF;

  IF raw ~* '^other$' THEN
    RETURN 'Other';
  END IF;

  IF char_length(raw) <= 40
    AND raw ~ '^[A-Za-z][A-Za-z .''-]+$'
    AND raw !~* '\m(the|this|please|licence|vehicle|holder|note|following)\M'
  THEN
    RETURN 'Other';
  END IF;

  RETURN 'unclear';
END;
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

REVOKE ALL ON FUNCTION public.admin_licence_authority_bucket(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_licence_authority_bucket(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_document_mismatch_count(jsonb, jsonb) TO authenticated, service_role;
