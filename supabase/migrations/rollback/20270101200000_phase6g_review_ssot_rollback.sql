-- Rollback Phase 6G review SQL. Restores the Phase 6F authority conflict check.

CREATE OR REPLACE FUNCTION public.document_authority_conflict(p_document_id uuid, p_table text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
AS $function$
  SELECT count(DISTINCT named) > 1
  FROM (
    SELECT public.named_licence_authority(public.document_layer_field(p_document_id, 'ocr_extracted', 'issuing_authority')) AS named
    UNION ALL
    SELECT public.named_licence_authority(p_table)
    UNION ALL
    SELECT public.named_licence_authority(public.document_layer_field(p_document_id, 'declared', 'issuing_authority'))
    UNION ALL
    SELECT public.named_licence_authority(public.document_layer_field(p_document_id, 'admin_confirmed', 'issuing_authority'))
  ) sources
  WHERE named IS NOT NULL;
$function$
;

DROP FUNCTION IF EXISTS public.admin_fleet_eligibility_v2();
DROP FUNCTION IF EXISTS public.compare_vrm(text, text);
DROP FUNCTION IF EXISTS public.vrm_format(text);
DROP FUNCTION IF EXISTS public.normalise_vrm(text);
