-- Licensing authority + number for PHV/PCO docs, optional operator licence on driver.
-- Driver app will write the same fields later.

ALTER TABLE public.driver_documents
  ADD COLUMN IF NOT EXISTS issuing_authority text,
  ADD COLUMN IF NOT EXISTS licence_number text;

ALTER TABLE public.vehicle_documents
  ADD COLUMN IF NOT EXISTS issuing_authority text,
  ADD COLUMN IF NOT EXISTS licence_number text;

ALTER TABLE public.drivers
  ADD COLUMN IF NOT EXISTS operator_licence_authority text,
  ADD COLUMN IF NOT EXISTS operator_licence_number text,
  ADD COLUMN IF NOT EXISTS operator_licence_expiry date;

COMMENT ON COLUMN public.driver_documents.issuing_authority IS
  'Who issued the licence: TfL, Castle Point, Hertsmere, or other council.';
COMMENT ON COLUMN public.driver_documents.licence_number IS
  'Licence / badge number used to verify on the issuer register.';
COMMENT ON COLUMN public.vehicle_documents.issuing_authority IS
  'Who issued the vehicle PHV licence.';
COMMENT ON COLUMN public.vehicle_documents.licence_number IS
  'Vehicle PHV licence number.';
COMMENT ON COLUMN public.drivers.operator_licence_authority IS
  'Optional PHV operator licence issuer. Many drivers also hold operator licences.';
COMMENT ON COLUMN public.drivers.operator_licence_number IS
  'Optional PHV operator licence number.';
COMMENT ON COLUMN public.drivers.operator_licence_expiry IS
  'Optional PHV operator licence expiry.';

CREATE OR REPLACE VIEW public.admin_driver_documents_v4 AS
 SELECT dd.id,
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
   FROM driver_documents dd
UNION ALL
 SELECT vd.id,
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
   FROM vehicle_documents vd
     JOIN vehicles v ON v.id = vd.vehicle_id;

CREATE OR REPLACE VIEW public.admin_driver_documents_with_reviewer_v4_fix AS
 SELECT d.id,
    d.driver_id,
    d.vehicle_id,
    d.entity_type,
    d.document_type,
    d.status,
    d.file_url,
    d.expiry_date,
    d.created_at,
    d.reviewed_at,
    d.reviewed_by,
    d.rejection_reason,
        CASE
            WHEN d.reviewed_by IS NULL THEN NULL::character varying
            ELSE u.email
        END AS reviewed_by_email,
        CASE
            WHEN d.reviewed_by IS NULL THEN NULL::text
            ELSE concat(u.raw_user_meta_data ->> 'first_name'::text, ' ', u.raw_user_meta_data ->> 'last_name'::text)
        END AS reviewed_by_name,
    d.issuing_authority,
    d.licence_number
   FROM admin_driver_documents_v4 d
     LEFT JOIN auth.users u ON u.id = d.reviewed_by;

CREATE OR REPLACE VIEW public.admin_driver_profile_v4 AS
 SELECT id,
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
    operator_licence_expiry
   FROM drivers d;

CREATE OR REPLACE VIEW public.admin_drivers_list_v4 AS
 SELECT p.id,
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
    p.operator_licence_expiry
   FROM admin_driver_profile_v4 p
     LEFT JOIN driver_compliance_v3 c ON c.driver_id = p.id;
