-- Phase 2 local preparation only. Do not apply to production without a separate authorisation.
-- Operational document fields: current official verification, then administrator confirmation, then declared.
-- OCR remains a proposal and is not an operational value.
-- Stale official verification from a previous document version is ignored.

CREATE OR REPLACE FUNCTION public.admin_best_document_field(p_document_id uuid, p_key text)
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    CASE
      WHEN official.document_id IS NOT NULL
        AND (official.source_document_id IS NULL OR official.source_document_id = src.document_id)
      THEN NULLIF(official.fields ->> p_key, '')
      ELSE NULL
    END,
    NULLIF(confirmed.fields ->> p_key, ''),
    NULLIF(declared.fields ->> p_key, '')
  )
  FROM (SELECT p_document_id AS document_id) src
  LEFT JOIN public.document_field_sets official
    ON official.document_id = src.document_id AND official.layer = 'officially_verified'
  LEFT JOIN public.document_field_sets confirmed
    ON confirmed.document_id = src.document_id AND confirmed.layer = 'admin_confirmed'
  LEFT JOIN public.document_field_sets declared
    ON declared.document_id = src.document_id AND declared.layer = 'declared';
$$;

REVOKE ALL ON FUNCTION public.admin_best_document_field(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_best_document_field(uuid, text) TO authenticated, service_role;
