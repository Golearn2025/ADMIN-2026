-- Phase 2B: structured document compliance data.
-- Additive only. Does not change Driver App views, eligibility, GPS, or storage buckets.
-- Additive structured compliance fields for Admin. Driver App views stay unchanged.

ALTER TABLE public.drivers
  ADD COLUMN IF NOT EXISTS operator_licence_holder_name text,
  ADD COLUMN IF NOT EXISTS operator_licence_operating_address text,
  ADD COLUMN IF NOT EXISTS operator_licence_issue_date date;

COMMENT ON COLUMN public.drivers.operator_licence_holder_name IS
  'Optional operator licence holder or company name. Independent from driver and vehicle licences.';
COMMENT ON COLUMN public.drivers.operator_licence_operating_address IS
  'Optional operator operating address.';
COMMENT ON COLUMN public.drivers.operator_licence_issue_date IS
  'Optional operator licence issue date.';

CREATE OR REPLACE VIEW public.admin_driver_profile_v4 AS
SELECT
  id,
  organization_id,
  first_name,
  last_name,
  email,
  phone,
  profile_photo_url,
  profile_photo_status,
  profile_photo_reviewed_by,
  profile_photo_reviewed_at,
  profile_photo_rejection_reason,
  is_active,
  is_approved,
  is_available,
  online_status,
  onboarding_status,
  status,
  status_reason,
  status_changed_at,
  rating_average,
  rating_count,
  created_at,
  updated_at,
  operator_licence_authority,
  operator_licence_number,
  operator_licence_expiry,
  operator_licence_holder_name,
  operator_licence_operating_address,
  operator_licence_issue_date
FROM public.drivers d;

CREATE OR REPLACE VIEW public.admin_drivers_list_v4 AS
SELECT
  p.id,
  p.organization_id,
  p.first_name,
  p.last_name,
  p.email,
  p.phone,
  p.profile_photo_url,
  p.profile_photo_status,
  p.profile_photo_reviewed_by,
  p.profile_photo_reviewed_at,
  p.profile_photo_rejection_reason,
  p.is_active,
  p.is_approved,
  p.is_available,
  p.online_status,
  p.onboarding_status,
  p.status,
  p.status_reason,
  p.status_changed_at,
  p.rating_average,
  p.rating_count,
  c.total_vehicles,
  c.approved_driver_docs,
  c.expired_driver_docs,
  c.approved_vehicle_docs,
  c.expired_vehicle_docs,
  c.driver_required_docs,
  c.vehicle_required_docs,
  c.total_required_docs,
  c.total_approved_docs,
  c.compliance_status,
  c.can_receive_jobs,
  p.created_at,
  p.updated_at,
  p.operator_licence_authority,
  p.operator_licence_number,
  p.operator_licence_expiry,
  p.operator_licence_holder_name,
  p.operator_licence_operating_address,
  p.operator_licence_issue_date
FROM public.admin_driver_profile_v4 p
LEFT JOIN public.driver_compliance_v3 c ON c.driver_id = p.id;

CREATE TABLE IF NOT EXISTS public.document_field_sets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  driver_id uuid NOT NULL REFERENCES public.drivers(id),
  vehicle_id uuid REFERENCES public.vehicles(id),
  entity_type text NOT NULL CHECK (entity_type IN ('driver_document', 'vehicle_document', 'operator_licence')),
  document_id uuid,
  document_type text NOT NULL,
  layer text NOT NULL CHECK (layer IN ('declared', 'ocr_extracted', 'admin_confirmed', 'officially_verified')),
  fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_document_id uuid,
  extracted_at timestamptz,
  confirmed_by uuid,
  confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT document_field_sets_document_required CHECK (
    (entity_type = 'operator_licence' AND document_id IS NULL)
    OR (entity_type <> 'operator_licence' AND document_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS document_field_sets_document_layer_uidx
  ON public.document_field_sets (document_id, layer)
  WHERE document_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS document_field_sets_operator_layer_uidx
  ON public.document_field_sets (driver_id, layer)
  WHERE entity_type = 'operator_licence';

CREATE INDEX IF NOT EXISTS document_field_sets_driver_idx
  ON public.document_field_sets (driver_id, document_type, layer);

CREATE TABLE IF NOT EXISTS public.document_field_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  driver_id uuid NOT NULL,
  document_id uuid,
  entity_type text NOT NULL,
  document_type text NOT NULL,
  layer text NOT NULL,
  field_key text NOT NULL,
  old_value text,
  new_value text,
  actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS document_field_audit_driver_idx
  ON public.document_field_audit (driver_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.dvla_licence_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  driver_id uuid NOT NULL REFERENCES public.drivers(id),
  document_id uuid,
  code_ciphertext text NOT NULL,
  code_expires_at timestamptz NOT NULL,
  used_at timestamptz,
  verification_date date,
  verification_result text CHECK (
    verification_result IS NULL
    OR verification_result IN ('pending', 'valid', 'invalid', 'expired', 'failed')
  ),
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS dvla_licence_checks_driver_idx
  ON public.dvla_licence_checks (driver_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.document_ocr_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  driver_id uuid NOT NULL,
  document_id uuid NOT NULL,
  entity_type text NOT NULL CHECK (entity_type IN ('driver_document', 'vehicle_document')),
  document_type text NOT NULL,
  provider_id text NOT NULL,
  status text NOT NULL CHECK (status IN ('queued', 'processing', 'completed', 'failed', 'skipped')),
  attempt integer NOT NULL DEFAULT 0,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.document_field_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_field_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dvla_licence_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_ocr_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS staff_select_document_field_sets ON public.document_field_sets;
CREATE POLICY staff_select_document_field_sets
ON public.document_field_sets FOR SELECT TO authenticated
USING (public.can_review_organization_documents(organization_id));

DROP POLICY IF EXISTS staff_insert_document_field_sets ON public.document_field_sets;
CREATE POLICY staff_insert_document_field_sets
ON public.document_field_sets FOR INSERT TO authenticated
WITH CHECK (public.can_review_organization_documents(organization_id));

DROP POLICY IF EXISTS staff_update_document_field_sets ON public.document_field_sets;
CREATE POLICY staff_update_document_field_sets
ON public.document_field_sets FOR UPDATE TO authenticated
USING (public.can_review_organization_documents(organization_id))
WITH CHECK (public.can_review_organization_documents(organization_id));

DROP POLICY IF EXISTS staff_select_document_field_audit ON public.document_field_audit;
CREATE POLICY staff_select_document_field_audit
ON public.document_field_audit FOR SELECT TO authenticated
USING (public.can_review_organization_documents(organization_id));

DROP POLICY IF EXISTS staff_insert_document_field_audit ON public.document_field_audit;
CREATE POLICY staff_insert_document_field_audit
ON public.document_field_audit FOR INSERT TO authenticated
WITH CHECK (public.can_review_organization_documents(organization_id));

DROP POLICY IF EXISTS staff_select_dvla_licence_checks ON public.dvla_licence_checks;
CREATE POLICY staff_select_dvla_licence_checks
ON public.dvla_licence_checks FOR SELECT TO authenticated
USING (public.can_review_organization_documents(organization_id));

DROP POLICY IF EXISTS staff_insert_dvla_licence_checks ON public.dvla_licence_checks;
CREATE POLICY staff_insert_dvla_licence_checks
ON public.dvla_licence_checks FOR INSERT TO authenticated
WITH CHECK (public.can_review_organization_documents(organization_id));

DROP POLICY IF EXISTS staff_update_dvla_licence_checks ON public.dvla_licence_checks;
CREATE POLICY staff_update_dvla_licence_checks
ON public.dvla_licence_checks FOR UPDATE TO authenticated
USING (public.can_review_organization_documents(organization_id))
WITH CHECK (public.can_review_organization_documents(organization_id));

DROP POLICY IF EXISTS staff_select_document_ocr_jobs ON public.document_ocr_jobs;
CREATE POLICY staff_select_document_ocr_jobs
ON public.document_ocr_jobs FOR SELECT TO authenticated
USING (public.can_review_organization_documents(organization_id));

DROP POLICY IF EXISTS staff_insert_document_ocr_jobs ON public.document_ocr_jobs;
CREATE POLICY staff_insert_document_ocr_jobs
ON public.document_ocr_jobs FOR INSERT TO authenticated
WITH CHECK (public.can_review_organization_documents(organization_id));

REVOKE ALL ON TABLE public.document_field_sets FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.document_field_audit FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.dvla_licence_checks FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.document_ocr_jobs FROM PUBLIC, anon;

GRANT SELECT, INSERT, UPDATE ON TABLE public.document_field_sets TO authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.document_field_audit TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.dvla_licence_checks TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.document_ocr_jobs TO authenticated, service_role;
