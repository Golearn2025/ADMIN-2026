-- Phase 6G. Prepared for separate review. Do not apply to production without owner authorisation.
-- The Admin app works without this migration and falls back to admin_fleet_eligibility_v1.
-- Rollback: supabase/migrations/rollback/20270101200000_phase6g_review_ssot_rollback.sql

-- Full central decision per driver, including vehicle, commercial standards and authorities.
CREATE OR REPLACE FUNCTION public.admin_fleet_eligibility_v2()
 RETURNS TABLE(driver_id uuid, payload jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT d.id, public.driver_job_eligibility(d.id, NULL, NULL)::jsonb
  FROM public.drivers d
  WHERE d.deleted_at IS NULL;
$function$;

REVOKE ALL ON FUNCTION public.admin_fleet_eligibility_v2() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_fleet_eligibility_v2() TO service_role;

-- An explicit administrator review of the issuing authority settles the evidence that was
-- reviewed. Evidence that changes afterwards, and any disagreement with the official value,
-- is still a conflict. Confirmations without a recorded review keep the previous behaviour.
CREATE OR REPLACE FUNCTION public.document_authority_conflict(p_document_id uuid, p_table text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
AS $function$
DECLARE
  v_ocr text := public.document_layer_field(p_document_id, 'ocr_extracted', 'issuing_authority');
  v_declared text := public.document_layer_field(p_document_id, 'declared', 'issuing_authority');
  v_confirmed text := public.document_layer_field(p_document_id, 'admin_confirmed', 'issuing_authority');
  v_official text := public.document_layer_field(p_document_id, 'officially_verified', 'issuing_authority');
  v_meta text := public.document_layer_field(p_document_id, 'admin_confirmed', '_reviewed');
  v_seen jsonb;
  v_count integer;
BEGIN
  IF v_meta IS NOT NULL AND public.named_licence_authority(v_confirmed) IS NOT NULL THEN
    BEGIN
      v_seen := v_meta::jsonb -> 'issuing_authority';
    EXCEPTION WHEN others THEN
      v_seen := NULL;
    END;
  END IF;

  IF v_seen IS NOT NULL
     AND coalesce(nullif(btrim(v_seen ->> 'ocr'), ''), '') = coalesce(v_ocr, '')
     AND coalesce(nullif(btrim(v_seen ->> 'declared'), ''), '') = coalesce(v_declared, '') THEN
    SELECT count(DISTINCT named) INTO v_count FROM (
      SELECT public.named_licence_authority(v_confirmed) AS named
      UNION ALL SELECT public.named_licence_authority(v_official)
      UNION ALL SELECT public.named_licence_authority(p_table)
    ) s WHERE named IS NOT NULL;
    RETURN v_count > 1;
  END IF;

  SELECT count(DISTINCT named) INTO v_count FROM (
    SELECT public.named_licence_authority(v_ocr) AS named
    UNION ALL SELECT public.named_licence_authority(p_table)
    UNION ALL SELECT public.named_licence_authority(v_declared)
    UNION ALL SELECT public.named_licence_authority(v_confirmed)
  ) s WHERE named IS NOT NULL;
  RETURN v_count > 1;
END;
$function$;

-- UK registration helpers mirroring lib/vehicles/vrm.ts. Read-only comparison; no stored value changes.
CREATE OR REPLACE FUNCTION public.normalise_vrm(p_value text)
 RETURNS text LANGUAGE sql IMMUTABLE
AS $function$
  SELECT regexp_replace(upper(coalesce(p_value, '')), '[[:space:]_.·•/\\|: -]+', '', 'g');
$function$;

CREATE OR REPLACE FUNCTION public.vrm_format(p_value text)
 RETURNS text LANGUAGE sql IMMUTABLE
AS $function$
  SELECT CASE
    WHEN length(v) NOT BETWEEN 2 AND 7 OR v !~ '^[A-Z0-9]+$' THEN NULL
    WHEN v ~ '^[A-HJ-PR-Y]{2}(0[2-9]|[1-9][0-9])[A-HJ-PR-Z]{3}$' THEN 'current'
    WHEN v ~ '^[A-HJ-NPR-TV-Y][1-9][0-9]{0,2}[A-HJ-PR-Y]{3}$' THEN 'prefix'
    WHEN v ~ '^[A-HJ-PR-Y]{3}[1-9][0-9]{0,2}[A-HJ-NPR-TV-Y]$' THEN 'suffix'
    WHEN v ~ '^([A-Z]{0,2}[IZ]|[A-Z]?[IZ][A-Z]|[IZ][A-Z]{1,2})[1-9][0-9]{0,3}$' OR v ~ '^[1-9][0-9]{0,3}[A-Z]{0,2}[IZ]$' THEN 'northern_ireland'
    WHEN v ~ '^[A-Z]{1,3}[1-9][0-9]{0,3}$' OR v ~ '^[1-9][0-9]{0,3}[A-Z]{1,3}$' THEN 'dateless'
  END
  FROM (SELECT public.normalise_vrm(p_value) AS v) s;
$function$;

CREATE OR REPLACE FUNCTION public.compare_vrm(p_read text, p_expected text)
 RETURNS text LANGUAGE plpgsql IMMUTABLE
AS $function$
DECLARE
  a text := public.normalise_vrm(p_read);
  b text := public.normalise_vrm(p_expected);
BEGIN
  IF a = '' OR b = '' THEN RETURN 'invalid_format'; END IF;
  IF btrim(p_read) = btrim(p_expected) THEN RETURN 'exact_match'; END IF;
  IF a = b THEN RETURN 'normalised_match'; END IF;
  -- Folding is used only to detect a possible misread. The result always needs confirmation.
  IF length(a) = length(b) AND public.vrm_format(b) IS NOT NULL
     AND translate(a, 'OIBSZ', '01852') = translate(b, 'OIBSZ', '01852') THEN
    RETURN CASE WHEN public.vrm_format(a) IS NOT NULL THEN 'ambiguous_match' ELSE 'probable_ocr_error' END;
  END IF;
  IF public.vrm_format(a) IS NULL THEN RETURN 'invalid_format'; END IF;
  RETURN 'genuine_mismatch';
END;
$function$;
