-- Phase 4 prepared migration. DO NOT APPLY without separate authorisation.
-- Lets a driver read own field sets and write only the declared layer.
-- Admin-confirmed and officially verified layers stay staff-only.
-- Drivers still cannot insert OCR jobs; uploads reuse the existing
-- enqueue_document_auto_review trigger on file_url.

CREATE OR REPLACE FUNCTION public.is_own_driver_row(p_driver_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.drivers d
    WHERE d.id = p_driver_id
      AND d.deleted_at IS NULL
      AND (d.auth_user_id = auth.uid() OR d.user_id = auth.uid())
  );
$$;

REVOKE ALL ON FUNCTION public.is_own_driver_row(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_own_driver_row(uuid) TO authenticated;

DROP POLICY IF EXISTS driver_select_own_document_field_sets ON public.document_field_sets;
CREATE POLICY driver_select_own_document_field_sets
ON public.document_field_sets FOR SELECT TO authenticated
USING (public.is_own_driver_row(driver_id));

DROP POLICY IF EXISTS driver_insert_own_declared_field_sets ON public.document_field_sets;
CREATE POLICY driver_insert_own_declared_field_sets
ON public.document_field_sets FOR INSERT TO authenticated
WITH CHECK (
  public.is_own_driver_row(driver_id)
  AND layer = 'declared'
);

DROP POLICY IF EXISTS driver_update_own_declared_field_sets ON public.document_field_sets;
CREATE POLICY driver_update_own_declared_field_sets
ON public.document_field_sets FOR UPDATE TO authenticated
USING (
  public.is_own_driver_row(driver_id)
  AND layer = 'declared'
)
WITH CHECK (
  public.is_own_driver_row(driver_id)
  AND layer = 'declared'
);
