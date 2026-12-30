-- Rollback for prepared Phase 4 driver declared-layer RLS. Do not run in production without authorisation.

DROP POLICY IF EXISTS driver_select_own_document_field_sets ON public.document_field_sets;
DROP POLICY IF EXISTS driver_insert_own_declared_field_sets ON public.document_field_sets;
DROP POLICY IF EXISTS driver_update_own_declared_field_sets ON public.document_field_sets;

DROP FUNCTION IF EXISTS public.is_own_driver_row(uuid);
