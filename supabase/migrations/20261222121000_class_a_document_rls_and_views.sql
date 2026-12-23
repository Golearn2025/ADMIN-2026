-- Class A: protect review fields, enable document RLS, keep compatible views.
-- Do NOT apply to production until staging sign-off.
-- Storage buckets stay public. File URLs and statuses are preserved.

CREATE OR REPLACE FUNCTION public.document_review_actor_is_privileged()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT
    auth.role() = 'service_role'
    OR (
      auth.uid() IS NULL
      AND current_user IN ('postgres', 'supabase_admin')
    );
$$;

CREATE OR REPLACE FUNCTION public.protect_driver_document_review_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org uuid;
  v_is_reviewer boolean;
  v_is_owner boolean;
  v_file_changed boolean;
BEGIN
  IF public.document_review_actor_is_privileged() THEN
    RETURN NEW;
  END IF;

  SELECT d.organization_id
    INTO v_org
  FROM public.drivers d
  WHERE d.id = COALESCE(NEW.driver_id, OLD.driver_id);

  v_is_reviewer := public.can_review_organization_documents(v_org);
  v_is_owner := EXISTS (
    SELECT 1
    FROM public.drivers d
    WHERE d.id = COALESCE(NEW.driver_id, OLD.driver_id)
      AND d.auth_user_id = auth.uid()
      AND d.deleted_at IS NULL
  );

  IF TG_OP = 'INSERT' THEN
    IF NOT v_is_reviewer AND NOT v_is_owner THEN
      RAISE EXCEPTION 'Not allowed to create this document'
        USING ERRCODE = '42501';
    END IF;

    IF NOT v_is_reviewer THEN
      NEW.status := 'pending';
      NEW.reviewed_by := NULL;
      NEW.reviewed_at := NULL;
    END IF;
    RETURN NEW;
  END IF;

  IF NOT v_is_reviewer AND NOT v_is_owner THEN
    RAISE EXCEPTION 'Not allowed to modify this document'
      USING ERRCODE = '42501';
  END IF;

  IF NOT v_is_reviewer THEN
    NEW.driver_id := OLD.driver_id;
    NEW.document_type := OLD.document_type;
    NEW.document_category := OLD.document_category;
    v_file_changed := NEW.file_url IS DISTINCT FROM OLD.file_url
      OR NEW.file_name IS DISTINCT FROM OLD.file_name;

    IF v_file_changed OR NEW.status = 'pending' THEN
      -- Resubmission and replacement always return to review.
      NEW.status := 'pending';
      NEW.reviewed_by := NULL;
      NEW.reviewed_at := NULL;
    ELSE
      NEW.status := OLD.status;
      NEW.reviewed_by := OLD.reviewed_by;
      NEW.reviewed_at := OLD.reviewed_at;
      NEW.rejection_reason := OLD.rejection_reason;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_vehicle_document_review_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org uuid;
  v_is_reviewer boolean;
  v_is_owner boolean;
  v_file_changed boolean;
BEGIN
  IF public.document_review_actor_is_privileged() THEN
    RETURN NEW;
  END IF;

  SELECT v.organization_id
    INTO v_org
  FROM public.vehicles v
  WHERE v.id = COALESCE(NEW.vehicle_id, OLD.vehicle_id);

  v_is_reviewer := public.can_review_organization_documents(v_org);
  v_is_owner := EXISTS (
    SELECT 1
    FROM public.vehicles v
    JOIN public.drivers d ON d.id = v.driver_id
    WHERE v.id = COALESCE(NEW.vehicle_id, OLD.vehicle_id)
      AND d.auth_user_id = auth.uid()
      AND d.deleted_at IS NULL
      AND v.deleted_at IS NULL
  );

  IF TG_OP = 'INSERT' THEN
    IF NOT v_is_reviewer AND NOT v_is_owner THEN
      RAISE EXCEPTION 'Not allowed to create this document'
        USING ERRCODE = '42501';
    END IF;

    IF NOT v_is_reviewer THEN
      NEW.status := 'pending';
      NEW.reviewed_by := NULL;
      NEW.reviewed_at := NULL;
    END IF;
    RETURN NEW;
  END IF;

  IF NOT v_is_reviewer AND NOT v_is_owner THEN
    RAISE EXCEPTION 'Not allowed to modify this document'
      USING ERRCODE = '42501';
  END IF;

  IF NOT v_is_reviewer THEN
    NEW.vehicle_id := OLD.vehicle_id;
    NEW.document_type := OLD.document_type;
    v_file_changed := NEW.file_url IS DISTINCT FROM OLD.file_url
      OR NEW.file_name IS DISTINCT FROM OLD.file_name;

    IF v_file_changed OR NEW.status = 'pending' THEN
      NEW.status := 'pending';
      NEW.reviewed_by := NULL;
      NEW.reviewed_at := NULL;
    ELSE
      NEW.status := OLD.status;
      NEW.reviewed_by := OLD.reviewed_by;
      NEW.reviewed_at := OLD.reviewed_at;
      NEW.rejection_reason := OLD.rejection_reason;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_driver_document_review_fields ON public.driver_documents;
CREATE TRIGGER trg_protect_driver_document_review_fields
BEFORE INSERT OR UPDATE ON public.driver_documents
FOR EACH ROW
EXECUTE FUNCTION public.protect_driver_document_review_fields();

DROP TRIGGER IF EXISTS trg_protect_vehicle_document_review_fields ON public.vehicle_documents;
CREATE TRIGGER trg_protect_vehicle_document_review_fields
BEFORE INSERT OR UPDATE ON public.vehicle_documents
FOR EACH ROW
EXECUTE FUNCTION public.protect_vehicle_document_review_fields();

ALTER TABLE public.driver_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicle_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_status_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rt_driver_docs ON public.driver_documents;
DROP POLICY IF EXISTS rt_vehicle_docs ON public.vehicle_documents;
DROP POLICY IF EXISTS "Allow service_role full access" ON public.driver_documents;
DROP POLICY IF EXISTS "Allow service_role full access" ON public.vehicle_documents;

DROP POLICY IF EXISTS drivers_select_own_documents ON public.driver_documents;
CREATE POLICY drivers_select_own_documents
ON public.driver_documents
FOR SELECT
TO authenticated
USING (
  driver_id IN (
    SELECT drivers.id
    FROM public.drivers
    WHERE drivers.auth_user_id = auth.uid()
      AND drivers.deleted_at IS NULL
  )
);

DROP POLICY IF EXISTS drivers_insert_own_documents ON public.driver_documents;
CREATE POLICY drivers_insert_own_documents
ON public.driver_documents
FOR INSERT
TO authenticated
WITH CHECK (
  driver_id IN (
    SELECT drivers.id
    FROM public.drivers
    WHERE drivers.auth_user_id = auth.uid()
      AND drivers.deleted_at IS NULL
  )
);

DROP POLICY IF EXISTS drivers_update_own_documents ON public.driver_documents;
CREATE POLICY drivers_update_own_documents
ON public.driver_documents
FOR UPDATE
TO authenticated
USING (
  driver_id IN (
    SELECT drivers.id
    FROM public.drivers
    WHERE drivers.auth_user_id = auth.uid()
      AND drivers.deleted_at IS NULL
  )
)
WITH CHECK (
  driver_id IN (
    SELECT drivers.id
    FROM public.drivers
    WHERE drivers.auth_user_id = auth.uid()
      AND drivers.deleted_at IS NULL
  )
);

DROP POLICY IF EXISTS staff_select_driver_documents ON public.driver_documents;
CREATE POLICY staff_select_driver_documents
ON public.driver_documents
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.drivers d
    WHERE d.id = driver_documents.driver_id
      AND public.can_review_organization_documents(d.organization_id)
  )
);

DROP POLICY IF EXISTS staff_insert_driver_documents ON public.driver_documents;
CREATE POLICY staff_insert_driver_documents
ON public.driver_documents
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.drivers d
    WHERE d.id = driver_documents.driver_id
      AND public.can_review_organization_documents(d.organization_id)
  )
);

DROP POLICY IF EXISTS staff_update_driver_documents ON public.driver_documents;
CREATE POLICY staff_update_driver_documents
ON public.driver_documents
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.drivers d
    WHERE d.id = driver_documents.driver_id
      AND public.can_review_organization_documents(d.organization_id)
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.drivers d
    WHERE d.id = driver_documents.driver_id
      AND public.can_review_organization_documents(d.organization_id)
  )
);

DROP POLICY IF EXISTS staff_delete_driver_documents ON public.driver_documents;
CREATE POLICY staff_delete_driver_documents
ON public.driver_documents
FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.drivers d
    WHERE d.id = driver_documents.driver_id
      AND public.can_review_organization_documents(d.organization_id)
  )
);

DROP POLICY IF EXISTS vehicle_documents_select_policy ON public.vehicle_documents;
CREATE POLICY vehicle_documents_select_policy
ON public.vehicle_documents
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.vehicles v
    JOIN public.drivers d ON d.id = v.driver_id
    WHERE v.id = vehicle_documents.vehicle_id
      AND d.auth_user_id = auth.uid()
      AND d.deleted_at IS NULL
      AND v.deleted_at IS NULL
  )
);

DROP POLICY IF EXISTS vehicle_documents_insert_policy ON public.vehicle_documents;
CREATE POLICY vehicle_documents_insert_policy
ON public.vehicle_documents
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.vehicles v
    JOIN public.drivers d ON d.id = v.driver_id
    WHERE v.id = vehicle_documents.vehicle_id
      AND d.auth_user_id = auth.uid()
      AND d.deleted_at IS NULL
      AND v.deleted_at IS NULL
  )
);

DROP POLICY IF EXISTS vehicle_documents_update_policy ON public.vehicle_documents;
CREATE POLICY vehicle_documents_update_policy
ON public.vehicle_documents
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.vehicles v
    JOIN public.drivers d ON d.id = v.driver_id
    WHERE v.id = vehicle_documents.vehicle_id
      AND d.auth_user_id = auth.uid()
      AND d.deleted_at IS NULL
      AND v.deleted_at IS NULL
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.vehicles v
    JOIN public.drivers d ON d.id = v.driver_id
    WHERE v.id = vehicle_documents.vehicle_id
      AND d.auth_user_id = auth.uid()
      AND d.deleted_at IS NULL
      AND v.deleted_at IS NULL
  )
);

DROP POLICY IF EXISTS staff_select_vehicle_documents ON public.vehicle_documents;
CREATE POLICY staff_select_vehicle_documents
ON public.vehicle_documents
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.vehicles v
    WHERE v.id = vehicle_documents.vehicle_id
      AND public.can_review_organization_documents(v.organization_id)
  )
);

DROP POLICY IF EXISTS staff_insert_vehicle_documents ON public.vehicle_documents;
CREATE POLICY staff_insert_vehicle_documents
ON public.vehicle_documents
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.vehicles v
    WHERE v.id = vehicle_documents.vehicle_id
      AND public.can_review_organization_documents(v.organization_id)
  )
);

DROP POLICY IF EXISTS staff_update_vehicle_documents ON public.vehicle_documents;
CREATE POLICY staff_update_vehicle_documents
ON public.vehicle_documents
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.vehicles v
    WHERE v.id = vehicle_documents.vehicle_id
      AND public.can_review_organization_documents(v.organization_id)
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.vehicles v
    WHERE v.id = vehicle_documents.vehicle_id
      AND public.can_review_organization_documents(v.organization_id)
  )
);

DROP POLICY IF EXISTS staff_delete_vehicle_documents ON public.vehicle_documents;
CREATE POLICY staff_delete_vehicle_documents
ON public.vehicle_documents
FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.vehicles v
    WHERE v.id = vehicle_documents.vehicle_id
      AND public.can_review_organization_documents(v.organization_id)
  )
);

DROP POLICY IF EXISTS "Allow authenticated inserts to status logs" ON public.document_status_logs;
DROP POLICY IF EXISTS allow_insert_logs ON public.document_status_logs;

DROP POLICY IF EXISTS staff_select_document_status_logs ON public.document_status_logs;
CREATE POLICY staff_select_document_status_logs
ON public.document_status_logs
FOR SELECT
TO authenticated
USING (public.can_review_organization_documents(organization_id));

DROP POLICY IF EXISTS staff_insert_document_status_logs ON public.document_status_logs;
CREATE POLICY staff_insert_document_status_logs
ON public.document_status_logs
FOR INSERT
TO authenticated
WITH CHECK (public.can_review_organization_documents(organization_id));

-- Driver App status changes fire log_driver_doc_status_change as the driver.
-- Keep audit logging working after the open INSERT policies are removed.
CREATE OR REPLACE FUNCTION public.log_driver_doc_status_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id uuid;
BEGIN
  v_actor_id := NULLIF(current_setting('app.current_user_id', true), '')::uuid;

  IF v_actor_id IS NULL THEN
    v_actor_id := COALESCE(auth.uid(), '00000000-0000-0000-0000-000000000000');
  END IF;

  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO document_status_logs (
      organization_id,
      document_id,
      entity_type,
      old_status,
      new_status,
      changed_by,
      created_at
    )
    VALUES (
      (SELECT organization_id FROM drivers WHERE id = NEW.driver_id),
      NEW.id,
      'driver',
      OLD.status,
      NEW.status,
      v_actor_id,
      now()
    );
  END IF;

  RETURN NEW;
END;
$$;

-- Compatible driver views: same columns, invoker rights, RLS applies.
CREATE OR REPLACE VIEW public.driver_app_documents
WITH (security_invoker = true) AS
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

CREATE OR REPLACE VIEW public.driver_app_vehicle_documents
WITH (security_invoker = true) AS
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

-- Admin document views stay owner-executed so reviewer identity joins keep working,
-- but rows are limited to document staff. Dispatcher/kiosk receive no rows.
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
JOIN public.drivers d ON d.id = dd.driver_id
WHERE public.can_review_organization_documents(d.organization_id)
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
JOIN public.vehicles v ON v.id = vd.vehicle_id
WHERE public.can_review_organization_documents(v.organization_id);

REVOKE ALL ON FUNCTION public.document_review_actor_is_privileged() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.protect_driver_document_review_fields() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.protect_vehicle_document_review_fields() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.document_review_actor_is_privileged() TO authenticated, service_role;
