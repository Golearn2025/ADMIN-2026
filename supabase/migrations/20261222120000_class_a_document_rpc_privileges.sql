-- Class A: secure document review RPCs and revoke unnecessary privileges.
-- Do NOT apply to production until staging sign-off.
-- Compatible with existing Admin callers:
--   approve_driver_document(p_document_id)
--   approve_driver_document(p_document_id, p_actor_id)
--   reject_* overloads with and without p_actor_id
-- p_actor_id is accepted and ignored. reviewed_by is always auth.uid().

CREATE OR REPLACE FUNCTION public.can_review_organization_documents(p_organization_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p_organization_id IS NOT NULL
    AND auth.uid() IS NOT NULL
    AND public.has_org_role(
      p_organization_id,
      ARRAY['root'::text, 'owner'::text, 'admin'::text]
    );
$$;

CREATE OR REPLACE FUNCTION public.require_document_reviewer(p_organization_id uuid)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid;
BEGIN
  v_actor := auth.uid();
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING ERRCODE = '42501';
  END IF;

  IF NOT public.can_review_organization_documents(p_organization_id) THEN
    RAISE EXCEPTION 'Document review is restricted to organization staff'
      USING ERRCODE = '42501';
  END IF;

  RETURN v_actor;
END;
$$;

CREATE OR REPLACE FUNCTION public.approve_driver_document(p_document_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org uuid;
  v_actor uuid;
BEGIN
  SELECT d.organization_id
    INTO v_org
  FROM public.driver_documents dd
  JOIN public.drivers d ON d.id = dd.driver_id
  WHERE dd.id = p_document_id;

  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Document not found'
      USING ERRCODE = 'P0002';
  END IF;

  v_actor := public.require_document_reviewer(v_org);

  UPDATE public.driver_documents
  SET
    status = 'approved',
    reviewed_by = v_actor,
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
SET search_path = public
AS $$
BEGIN
  -- p_actor_id is retained for existing Admin bulk callers and is never trusted.
  PERFORM p_actor_id;
  PERFORM public.approve_driver_document(p_document_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_driver_document(p_document_id uuid, p_rejection_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org uuid;
  v_actor uuid;
BEGIN
  IF p_rejection_reason IS NULL OR length(trim(p_rejection_reason)) = 0 THEN
    RAISE EXCEPTION 'Rejection reason is required'
      USING ERRCODE = '22023';
  END IF;

  SELECT d.organization_id
    INTO v_org
  FROM public.driver_documents dd
  JOIN public.drivers d ON d.id = dd.driver_id
  WHERE dd.id = p_document_id;

  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Document not found'
      USING ERRCODE = 'P0002';
  END IF;

  v_actor := public.require_document_reviewer(v_org);

  UPDATE public.driver_documents
  SET
    status = 'rejected',
    reviewed_by = v_actor,
    reviewed_at = now(),
    rejection_reason = p_rejection_reason
  WHERE id = p_document_id
    AND status IS DISTINCT FROM 'rejected';
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_driver_document(
  p_document_id uuid,
  p_rejection_reason text,
  p_actor_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM p_actor_id;
  PERFORM public.reject_driver_document(p_document_id, p_rejection_reason);
END;
$$;

CREATE OR REPLACE FUNCTION public.approve_vehicle_document(p_document_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org uuid;
  v_actor uuid;
  v_vehicle_id uuid;
BEGIN
  SELECT v.organization_id, vd.vehicle_id
    INTO v_org, v_vehicle_id
  FROM public.vehicle_documents vd
  JOIN public.vehicles v ON v.id = vd.vehicle_id
  WHERE vd.id = p_document_id;

  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Document not found'
      USING ERRCODE = 'P0002';
  END IF;

  v_actor := public.require_document_reviewer(v_org);

  UPDATE public.vehicle_documents
  SET
    status = 'approved',
    reviewed_by = v_actor,
    reviewed_at = now(),
    rejection_reason = null
  WHERE id = p_document_id
    AND status IS DISTINCT FROM 'approved';

  IF v_vehicle_id IS NOT NULL THEN
    PERFORM public.sync_vehicle_status(v_vehicle_id);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.approve_vehicle_document(p_document_id uuid, p_actor_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM p_actor_id;
  PERFORM public.approve_vehicle_document(p_document_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_vehicle_document(p_document_id uuid, p_rejection_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org uuid;
  v_actor uuid;
  v_vehicle_id uuid;
BEGIN
  IF p_rejection_reason IS NULL OR length(trim(p_rejection_reason)) = 0 THEN
    RAISE EXCEPTION 'Rejection reason is required'
      USING ERRCODE = '22023';
  END IF;

  SELECT v.organization_id, vd.vehicle_id
    INTO v_org, v_vehicle_id
  FROM public.vehicle_documents vd
  JOIN public.vehicles v ON v.id = vd.vehicle_id
  WHERE vd.id = p_document_id;

  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Document not found'
      USING ERRCODE = 'P0002';
  END IF;

  v_actor := public.require_document_reviewer(v_org);

  UPDATE public.vehicle_documents
  SET
    status = 'rejected',
    reviewed_by = v_actor,
    reviewed_at = now(),
    rejection_reason = p_rejection_reason
  WHERE id = p_document_id
    AND status IS DISTINCT FROM 'rejected';

  IF v_vehicle_id IS NOT NULL THEN
    PERFORM public.sync_vehicle_status(v_vehicle_id);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.reject_vehicle_document(
  p_document_id uuid,
  p_rejection_reason text,
  p_actor_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM p_actor_id;
  PERFORM public.reject_vehicle_document(p_document_id, p_rejection_reason);
END;
$$;

REVOKE ALL ON FUNCTION public.can_review_organization_documents(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.require_document_reviewer(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_review_organization_documents(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.require_document_reviewer(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.approve_driver_document(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.approve_driver_document(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reject_driver_document(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reject_driver_document(uuid, text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.approve_vehicle_document(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.approve_vehicle_document(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reject_vehicle_document(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reject_vehicle_document(uuid, text, uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.approve_driver_document(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.approve_driver_document(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reject_driver_document(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reject_driver_document(uuid, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.approve_vehicle_document(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.approve_vehicle_document(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reject_vehicle_document(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reject_vehicle_document(uuid, text, uuid) TO authenticated, service_role;

-- Sensitive document relations: remove anonymous access. Authenticated access remains
-- and is constrained later by RLS.
REVOKE ALL ON TABLE public.driver_documents FROM anon;
REVOKE ALL ON TABLE public.vehicle_documents FROM anon;
REVOKE ALL ON TABLE public.document_status_logs FROM anon;

REVOKE ALL ON TABLE public.driver_app_documents FROM anon;
REVOKE ALL ON TABLE public.driver_app_vehicle_documents FROM anon;
REVOKE ALL ON TABLE public.admin_driver_documents_v4 FROM anon;
REVOKE ALL ON TABLE public.admin_driver_documents_with_reviewer FROM anon;
REVOKE ALL ON TABLE public.admin_driver_documents_with_reviewer_v2 FROM anon;
REVOKE ALL ON TABLE public.admin_driver_documents_with_reviewer_v3 FROM anon;
REVOKE ALL ON TABLE public.admin_driver_documents_with_reviewer_v4 FROM anon;
REVOKE ALL ON TABLE public.admin_driver_documents_with_reviewer_v4_fix FROM anon;
REVOKE ALL ON TABLE public.admin_vehicle_documents_v4 FROM anon;
REVOKE ALL ON TABLE public.admin_vehicle_documents_with_reviewer_v3 FROM anon;
REVOKE ALL ON TABLE public.admin_vehicle_documents_with_reviewer_v4 FROM anon;
REVOKE ALL ON TABLE public.admin_document_history_v4 FROM anon;
REVOKE ALL ON TABLE public.driver_compliance_v1 FROM anon;
REVOKE ALL ON TABLE public.driver_compliance_v2 FROM anon;
REVOKE ALL ON TABLE public.driver_compliance_v3 FROM anon;

-- Live map views stay available to signed-in apps. Anonymous reads are unnecessary.
REVOKE ALL ON TABLE public.app_driver_live_map FROM anon;
REVOKE ALL ON TABLE public.admin_live_drivers_v1 FROM anon;
REVOKE ALL ON TABLE public.admin_live_drivers_map_v1 FROM anon;

GRANT SELECT ON TABLE public.driver_app_documents TO authenticated, service_role;
GRANT SELECT ON TABLE public.driver_app_vehicle_documents TO authenticated, service_role;
GRANT SELECT ON TABLE public.app_driver_live_map TO authenticated, service_role;
GRANT SELECT ON TABLE public.admin_live_drivers_v1 TO authenticated, service_role;
GRANT SELECT ON TABLE public.admin_live_drivers_map_v1 TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.driver_documents TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.vehicle_documents TO authenticated, service_role;
