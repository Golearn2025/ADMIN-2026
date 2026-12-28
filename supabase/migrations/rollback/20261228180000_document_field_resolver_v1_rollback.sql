-- Rollback to the previous operational helper: confirmed, then declared, then OCR.
-- Local only. Production has not received the Phase 2 migration.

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

REVOKE ALL ON FUNCTION public.admin_best_document_field(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_best_document_field(uuid, text) TO authenticated, service_role;
