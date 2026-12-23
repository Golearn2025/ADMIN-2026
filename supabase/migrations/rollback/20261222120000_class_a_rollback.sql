-- Rollback for Class A security migrations.
-- Restores the pre-Class A review RPCs, grants, RLS flags and public-read policies.
-- Apply only after an explicit rollback decision. This re-opens the previous exposures.

CREATE OR REPLACE FUNCTION public.approve_driver_document(p_document_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE driver_documents
  SET
    status = 'approved',
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    rejection_reason = null
  WHERE id = p_document_id
    AND status IS DISTINCT FROM 'approved';
END;
$$;

CREATE OR REPLACE FUNCTION public.approve_driver_document(p_document_id uuid, p_actor_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  PERFORM set_config('app.current_user_id', p_actor_id::text, true);

  UPDATE driver_documents
  SET
    status = 'approved',
    reviewed_by = p_actor_id,
    reviewed_at = now(),
    rejection_reason = null
  WHERE id = p_document_id
    AND status IS DISTINCT FROM 'approved';
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_driver_document(p_document_id uuid, p_rejection_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE driver_documents
  SET
    status = 'rejected',
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    rejection_reason = p_rejection_reason
  WHERE id = p_document_id
    AND status IS DISTINCT FROM 'rejected';
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_driver_document(p_document_id uuid, p_rejection_reason text, p_actor_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  PERFORM set_config('app.current_user_id', p_actor_id::text, true);

  UPDATE driver_documents
  SET
    status = 'rejected',
    reviewed_by = p_actor_id,
    reviewed_at = now(),
    rejection_reason = p_rejection_reason
  WHERE id = p_document_id
    AND status IS DISTINCT FROM 'rejected';
END;
$$;

CREATE OR REPLACE FUNCTION public.approve_vehicle_document(p_document_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_vehicle_id uuid;
BEGIN
  SELECT vehicle_id INTO v_vehicle_id
  FROM vehicle_documents
  WHERE id = p_document_id;

  UPDATE vehicle_documents
  SET
    status = 'approved',
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    rejection_reason = null
  WHERE id = p_document_id;

  IF v_vehicle_id IS NOT NULL THEN
    PERFORM sync_vehicle_status(v_vehicle_id);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.approve_vehicle_document(p_document_id uuid, p_actor_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_vehicle_id uuid;
BEGIN
  PERFORM set_config('app.current_user_id', p_actor_id::text, true);

  SELECT vehicle_id INTO v_vehicle_id
  FROM vehicle_documents
  WHERE id = p_document_id;

  UPDATE vehicle_documents
  SET
    status = 'approved',
    reviewed_by = p_actor_id,
    reviewed_at = now(),
    rejection_reason = null
  WHERE id = p_document_id
    AND status IS DISTINCT FROM 'approved';

  IF v_vehicle_id IS NOT NULL THEN
    PERFORM sync_vehicle_status(v_vehicle_id);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_vehicle_document(p_document_id uuid, p_rejection_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_vehicle_id uuid;
BEGIN
  SELECT vehicle_id INTO v_vehicle_id
  FROM vehicle_documents
  WHERE id = p_document_id;

  UPDATE vehicle_documents
  SET
    status = 'rejected',
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    rejection_reason = p_rejection_reason
  WHERE id = p_document_id
    AND status IS DISTINCT FROM 'rejected';

  IF v_vehicle_id IS NOT NULL THEN
    PERFORM sync_vehicle_status(v_vehicle_id);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_vehicle_document(p_document_id uuid, p_rejection_reason text, p_actor_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_vehicle_id uuid;
BEGIN
  PERFORM set_config('app.current_user_id', p_actor_id::text, true);

  SELECT vehicle_id INTO v_vehicle_id
  FROM vehicle_documents
  WHERE id = p_document_id;

  UPDATE vehicle_documents
  SET
    status = 'rejected',
    reviewed_by = p_actor_id,
    reviewed_at = now(),
    rejection_reason = p_rejection_reason
  WHERE id = p_document_id
    AND status IS DISTINCT FROM 'rejected';

  IF v_vehicle_id IS NOT NULL THEN
    PERFORM sync_vehicle_status(v_vehicle_id);
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.approve_driver_document(uuid) TO PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.approve_driver_document(uuid, uuid) TO PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reject_driver_document(uuid, text) TO PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reject_driver_document(uuid, text, uuid) TO PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.approve_vehicle_document(uuid) TO PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.approve_vehicle_document(uuid, uuid) TO PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reject_vehicle_document(uuid, text) TO PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reject_vehicle_document(uuid, text, uuid) TO PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS trg_protect_driver_document_review_fields ON public.driver_documents;
DROP TRIGGER IF EXISTS trg_protect_vehicle_document_review_fields ON public.vehicle_documents;

ALTER TABLE public.driver_documents DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicle_documents DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS staff_select_driver_documents ON public.driver_documents;
DROP POLICY IF EXISTS staff_insert_driver_documents ON public.driver_documents;
DROP POLICY IF EXISTS staff_update_driver_documents ON public.driver_documents;
DROP POLICY IF EXISTS staff_delete_driver_documents ON public.driver_documents;
DROP POLICY IF EXISTS staff_select_vehicle_documents ON public.vehicle_documents;
DROP POLICY IF EXISTS staff_insert_vehicle_documents ON public.vehicle_documents;
DROP POLICY IF EXISTS staff_update_vehicle_documents ON public.vehicle_documents;
DROP POLICY IF EXISTS staff_delete_vehicle_documents ON public.vehicle_documents;
DROP POLICY IF EXISTS staff_select_document_status_logs ON public.document_status_logs;
DROP POLICY IF EXISTS staff_insert_document_status_logs ON public.document_status_logs;

CREATE POLICY rt_driver_docs ON public.driver_documents FOR SELECT TO public USING (true);
CREATE POLICY rt_vehicle_docs ON public.vehicle_documents FOR SELECT TO public USING (true);

CREATE OR REPLACE VIEW public.driver_app_documents AS
SELECT
  dd.id,
  d.organization_id,
  dd.driver_id,
  dd.document_type,
  dd.status,
  dd.expiry_date,
  dd.file_url,
  dd.created_at
FROM public.driver_documents dd
JOIN public.drivers d ON d.id = dd.driver_id;

CREATE OR REPLACE VIEW public.driver_app_vehicle_documents AS
SELECT
  vd.id,
  v.organization_id,
  v.driver_id,
  vd.vehicle_id,
  vd.document_type,
  vd.status,
  vd.expiry_date,
  vd.file_url,
  vd.file_name,
  vd.upload_date,
  vd.rejection_reason,
  vd.created_at
FROM public.vehicle_documents vd
JOIN public.vehicles v ON v.id = vd.vehicle_id
WHERE v.deleted_at IS NULL;

CREATE OR REPLACE VIEW public.admin_driver_documents_v4 AS
SELECT
  dd.id,
  dd.driver_id,
  NULL::uuid AS vehicle_id,
  'driver'::text AS entity_type,
  dd.document_type,
  dd.status,
  dd.file_url,
  dd.expiry_date,
  dd.created_at,
  dd.reviewed_at,
  dd.reviewed_by,
  dd.rejection_reason,
  dd.issuing_authority,
  dd.licence_number
FROM public.driver_documents dd
UNION ALL
SELECT
  vd.id,
  v.driver_id,
  vd.vehicle_id,
  'vehicle'::text AS entity_type,
  vd.document_type,
  vd.status,
  vd.file_url,
  vd.expiry_date,
  vd.created_at,
  vd.reviewed_at,
  vd.reviewed_by,
  vd.rejection_reason,
  vd.issuing_authority,
  vd.licence_number
FROM public.vehicle_documents vd
JOIN public.vehicles v ON v.id = vd.vehicle_id;

GRANT ALL ON TABLE public.driver_documents TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.vehicle_documents TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.driver_app_documents TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.driver_app_vehicle_documents TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.admin_driver_documents_v4 TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.admin_driver_documents_with_reviewer_v4_fix TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.app_driver_live_map TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.admin_live_drivers_v1 TO anon, authenticated, service_role;

ALTER TABLE public.driver_locations DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS driver_locations_select_authenticated ON public.driver_locations;
DROP POLICY IF EXISTS driver_locations_insert_own ON public.driver_locations;
DROP POLICY IF EXISTS driver_locations_update_own ON public.driver_locations;
DROP POLICY IF EXISTS driver_locations_delete_own ON public.driver_locations;
GRANT ALL ON TABLE public.driver_locations TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.log_driver_doc_status_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_actor_id uuid;
BEGIN
  v_actor_id := NULLIF(current_setting('app.current_user_id', true), '')::uuid;
  IF v_actor_id IS NULL THEN
    v_actor_id := '00000000-0000-0000-0000-000000000000';
  END IF;
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO document_status_logs (
      organization_id, document_id, entity_type, old_status, new_status, changed_by, created_at
    ) VALUES (
      (SELECT organization_id FROM drivers WHERE id = NEW.driver_id),
      NEW.id, 'driver', OLD.status, NEW.status, v_actor_id, now()
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP POLICY IF EXISTS "Allow authenticated inserts to status logs" ON public.document_status_logs;
CREATE POLICY "Allow authenticated inserts to status logs"
ON public.document_status_logs
FOR INSERT
TO authenticated
WITH CHECK (true);
DROP POLICY IF EXISTS allow_insert_logs ON public.document_status_logs;
CREATE POLICY allow_insert_logs
ON public.document_status_logs
FOR INSERT
TO authenticated
WITH CHECK (true);

DROP FUNCTION IF EXISTS public.require_document_reviewer(uuid);
DROP FUNCTION IF EXISTS public.can_review_organization_documents(uuid);
DROP FUNCTION IF EXISTS public.protect_driver_document_review_fields();
DROP FUNCTION IF EXISTS public.protect_vehicle_document_review_fields();
DROP FUNCTION IF EXISTS public.document_review_actor_is_privileged();
DROP FUNCTION IF EXISTS public.can_read_driver_location(uuid);
DROP FUNCTION IF EXISTS public.is_online_map_driver();
