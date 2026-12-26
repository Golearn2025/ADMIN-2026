-- Compliance, operations and reporting foundation.
-- Additive only. Does not change Driver App views, eligibility, GPS, or storage buckets.

CREATE TABLE IF NOT EXISTS public.compliance_operator_profile (
  organization_id uuid PRIMARY KEY,
  legal_name text NOT NULL DEFAULT 'Vantage Lane Ltd',
  trading_name text,
  operator_licence_number text NOT NULL DEFAULT '12165',
  operator_licence_authority text NOT NULL DEFAULT 'TfL',
  licensed_capacity integer NOT NULL DEFAULT 10 CHECK (licensed_capacity > 0),
  operating_centre text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

CREATE TABLE IF NOT EXISTS public.compliance_driver_register (
  driver_id uuid PRIMARY KEY REFERENCES public.drivers(id),
  organization_id uuid NOT NULL,
  address text,
  postcode text,
  date_of_birth date,
  national_insurance_number text,
  call_sign text,
  right_to_work_status text,
  right_to_work_checked_on date,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

CREATE INDEX IF NOT EXISTS compliance_driver_register_org_idx
  ON public.compliance_driver_register (organization_id);

CREATE TABLE IF NOT EXISTS public.compliance_driver_availability_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  driver_id uuid NOT NULL REFERENCES public.drivers(id),
  started_on date NOT NULL,
  ended_on date,
  restart_on date,
  finish_on date,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT compliance_driver_availability_dates CHECK (
    ended_on IS NULL OR ended_on >= started_on
  )
);

CREATE INDEX IF NOT EXISTS compliance_driver_availability_driver_idx
  ON public.compliance_driver_availability_periods (driver_id, started_on DESC);

CREATE TABLE IF NOT EXISTS public.compliance_vehicle_register (
  vehicle_id uuid PRIMARY KEY REFERENCES public.vehicles(id),
  organization_id uuid NOT NULL,
  colour text,
  keeper_name text,
  keeper_address text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

CREATE INDEX IF NOT EXISTS compliance_vehicle_register_org_idx
  ON public.compliance_vehicle_register (organization_id);

CREATE TABLE IF NOT EXISTS public.compliance_vehicle_availability_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  vehicle_id uuid NOT NULL REFERENCES public.vehicles(id),
  started_on date NOT NULL,
  ceased_on date,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT compliance_vehicle_availability_dates CHECK (
    ceased_on IS NULL OR ceased_on >= started_on
  )
);

CREATE INDEX IF NOT EXISTS compliance_vehicle_availability_vehicle_idx
  ON public.compliance_vehicle_availability_periods (vehicle_id, started_on DESC);

CREATE TABLE IF NOT EXISTS public.compliance_staff_register (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  member_user_id uuid,
  full_name text NOT NULL,
  date_of_birth date,
  date_of_entry date NOT NULL,
  dbs_certificate_number text,
  dbs_issued_on date,
  dbs_seen_on date,
  ceased_on date,
  role_label text,
  accepts_bookings boolean NOT NULL DEFAULT false,
  dispatches_vehicles boolean NOT NULL DEFAULT false,
  operating_centre text,
  dbs_checked_by uuid,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS compliance_staff_register_org_idx
  ON public.compliance_staff_register (organization_id, is_active, date_of_entry DESC);

CREATE TABLE IF NOT EXISTS public.ops_reference_counters (
  organization_id uuid NOT NULL,
  prefix text NOT NULL,
  year integer NOT NULL,
  last_value integer NOT NULL DEFAULT 0,
  PRIMARY KEY (organization_id, prefix, year)
);

CREATE TABLE IF NOT EXISTS public.ops_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  case_kind text NOT NULL CHECK (case_kind IN ('complaint', 'compliment', 'lost_item', 'found_item', 'incident')),
  reference text NOT NULL,
  status text NOT NULL,
  priority text NOT NULL DEFAULT 'normal',
  category text,
  reported_by_kind text,
  against_kind text,
  complainant_name text,
  complainant_address text,
  complainant_phone text,
  details text NOT NULL,
  method_to_resolve text,
  result text,
  company_representative_name text,
  contact_channel text,
  booking_id uuid,
  driver_id uuid,
  vehicle_id uuid,
  related_booking_at timestamptz,
  occurred_at timestamptz,
  lost_or_found_place text,
  storage_location text,
  handed_in_by text,
  returned_to text,
  returned_on date,
  disposal_method text,
  incident_type text,
  severity text,
  immediate_action text,
  assigned_to uuid,
  assigned_to_name text,
  created_by uuid NOT NULL,
  created_by_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid,
  closed_at timestamptz,
  closed_by uuid,
  authority_notified boolean NOT NULL DEFAULT false,
  linked_case_id uuid,
  CONSTRAINT ops_cases_reference_unique UNIQUE (organization_id, reference)
);

CREATE INDEX IF NOT EXISTS ops_cases_org_kind_idx
  ON public.ops_cases (organization_id, case_kind, created_at DESC);
CREATE INDEX IF NOT EXISTS ops_cases_booking_idx
  ON public.ops_cases (booking_id);
CREATE INDEX IF NOT EXISTS ops_cases_status_idx
  ON public.ops_cases (organization_id, status);

CREATE TABLE IF NOT EXISTS public.ops_case_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  case_id uuid NOT NULL REFERENCES public.ops_cases(id),
  event_type text NOT NULL,
  from_status text,
  to_status text,
  note text,
  actor_id uuid,
  actor_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ops_case_events_case_idx
  ON public.ops_case_events (case_id, created_at);

CREATE TABLE IF NOT EXISTS public.ops_case_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  case_id uuid NOT NULL REFERENCES public.ops_cases(id),
  file_name text NOT NULL,
  file_url text,
  notes text,
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.booking_journey_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  booking_id uuid NOT NULL,
  booking_reference text,
  accepted_by uuid,
  accepted_by_name text,
  accepted_at timestamptz,
  dispatched_by uuid,
  dispatched_by_name text,
  dispatched_at timestamptz,
  booked_at timestamptz,
  journey_at timestamptz,
  customer_name text,
  customer_phone text,
  pickup_address text,
  destination_address text,
  destination_postcode text,
  fare_quoted_pence integer,
  driver_id uuid,
  driver_full_name text,
  driver_phv_licence_number text,
  driver_licensing_authority text,
  vehicle_id uuid,
  vehicle_registration text,
  vehicle_make text,
  vehicle_phv_licence_number text,
  vehicle_licensing_authority text,
  operator_licence_number text,
  subcontract_operator_name text,
  subcontract_operator_licence text,
  operating_centre text,
  booking_source text,
  booking_status text,
  snapshot_reason text NOT NULL DEFAULT 'manual',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS booking_journey_snapshots_booking_uidx
  ON public.booking_journey_snapshots (booking_id);

CREATE TABLE IF NOT EXISTS public.licence_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  entity_type text NOT NULL CHECK (entity_type IN ('driver_phv', 'vehicle_phv', 'dvla', 'mot', 'insurance', 'operator')),
  entity_id uuid NOT NULL,
  driver_id uuid,
  vehicle_id uuid,
  licence_number text,
  issuing_authority text,
  verified_at timestamptz NOT NULL DEFAULT now(),
  method text NOT NULL DEFAULT 'manual',
  result text NOT NULL CHECK (result IN ('pending', 'valid', 'invalid', 'expired', 'failed', 'not_checked')),
  evidence text,
  checked_by uuid,
  checked_by_name text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS licence_verifications_entity_idx
  ON public.licence_verifications (organization_id, entity_type, entity_id, verified_at DESC);

CREATE TABLE IF NOT EXISTS public.compliance_subcontractors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  company_name text NOT NULL,
  operator_licence_number text,
  issuing_authority text,
  licence_expiry date,
  operating_address text,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.compliance_subcontracted_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  booking_id uuid,
  booking_reference text,
  subcontractor_id uuid REFERENCES public.compliance_subcontractors(id),
  direction text NOT NULL CHECK (direction IN ('out', 'in')),
  subcontracted_at timestamptz NOT NULL DEFAULT now(),
  subcontracted_by uuid,
  subcontracted_by_name text,
  responsible_company text,
  fulfilling_driver_name text,
  fulfilling_vehicle_registration text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.operator_compliance_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  item_key text NOT NULL,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'not_checked' CHECK (status IN ('not_checked', 'compliant', 'action_needed', 'not_applicable')),
  evidence_note text,
  evidence_url text,
  checked_at timestamptz,
  checked_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT operator_compliance_items_unique UNIQUE (organization_id, item_key)
);

CREATE TABLE IF NOT EXISTS public.operator_inspections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  inspection_on date NOT NULL,
  inspector_name text,
  findings text,
  required_actions text,
  assigned_to uuid,
  assigned_to_name text,
  deadline_on date,
  evidence text,
  correspondence text,
  response_sent_at timestamptz,
  response_sent_by uuid,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'responded', 'resolved')),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.report_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  report_type text NOT NULL,
  period_from date,
  period_to date,
  filters jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'submitted', 'superseded')),
  record_count integer NOT NULL DEFAULT 0,
  validation_errors jsonb NOT NULL DEFAULT '[]'::jsonb,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  generated_by uuid,
  generated_by_name text,
  generated_at timestamptz NOT NULL DEFAULT now(),
  approved_by uuid,
  approved_by_name text,
  approved_at timestamptz,
  submitted_by uuid,
  submitted_by_name text,
  submitted_at timestamptz,
  submission_confirmation text
);

CREATE INDEX IF NOT EXISTS report_versions_org_idx
  ON public.report_versions (organization_id, report_type, generated_at DESC);

CREATE OR REPLACE FUNCTION public.next_ops_reference(
  p_organization_id uuid,
  p_prefix text
) RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  v_year integer := EXTRACT(YEAR FROM timezone('Europe/London', now()))::integer;
  v_next integer;
BEGIN
  INSERT INTO public.ops_reference_counters (organization_id, prefix, year, last_value)
  VALUES (p_organization_id, p_prefix, v_year, 1)
  ON CONFLICT (organization_id, prefix, year)
  DO UPDATE SET last_value = public.ops_reference_counters.last_value + 1
  RETURNING last_value INTO v_next;

  RETURN p_prefix || '-' || v_year::text || '-' || lpad(v_next::text, 4, '0');
END;
$$;

CREATE OR REPLACE VIEW public.admin_driver_register_v1
WITH (security_invoker = true) AS
SELECT
  d.id AS driver_id,
  d.organization_id,
  d.profile_photo_url AS photograph,
  d.last_name AS surname,
  d.first_name AS first_and_middle_names,
  trim(concat_ws(' ', d.first_name, d.last_name)) AS driver_name,
  d.email,
  d.phone,
  d.is_active,
  d.is_approved,
  d.status AS platform_status,
  COALESCE(r.address, pco_fields.fields->>'address', dl_fields.fields->>'address') AS address,
  r.postcode,
  COALESCE(r.date_of_birth, e.date_of_birth) AS date_of_birth,
  r.national_insurance_number,
  pco.licence_number AS phv_licence_number,
  pco.issuing_authority AS phv_issuing_authority,
  pco.expiry_date AS phv_licence_expiry,
  r.call_sign,
  avail.started_on AS date_first_available,
  avail.ended_on AS date_of_leaving,
  avail.restart_on AS restart_date,
  avail.finish_on AS finish_date,
  (dl.file_url IS NOT NULL) AS has_driving_licence_copy,
  (pco.file_url IS NOT NULL) AS has_phv_licence_copy,
  dl.licence_number AS dvla_licence_number,
  dl.expiry_date AS dvla_licence_expiry,
  dl_fields.fields->>'issue_date' AS dvla_issue_date,
  pco_fields.fields->>'issue_date' AS phv_issue_date,
  r.right_to_work_status,
  r.right_to_work_checked_on,
  lv.verified_at AS last_verification_at,
  lv.result AS verification_result,
  lv.checked_by_name AS verified_by_name,
  c.can_receive_jobs,
  c.compliance_status,
  d.created_at,
  d.operator_licence_authority,
  d.operator_licence_number
FROM public.drivers d
LEFT JOIN public.compliance_driver_register r ON r.driver_id = d.id
LEFT JOIN public.driver_profile_extended e ON e.driver_id = d.id
LEFT JOIN public.driver_compliance_v3 c ON c.driver_id = d.id
LEFT JOIN LATERAL (
  SELECT dd.licence_number, dd.issuing_authority, dd.expiry_date, dd.file_url, dd.id
  FROM public.driver_documents dd
  WHERE dd.driver_id = d.id AND dd.document_type = 'pco_licence'
  ORDER BY dd.created_at DESC NULLS LAST
  LIMIT 1
) pco ON true
LEFT JOIN LATERAL (
  SELECT dd.licence_number, dd.expiry_date, dd.file_url, dd.id
  FROM public.driver_documents dd
  WHERE dd.driver_id = d.id AND dd.document_type = 'driving_licence'
  ORDER BY dd.created_at DESC NULLS LAST
  LIMIT 1
) dl ON true
LEFT JOIN public.document_field_sets pco_fields
  ON pco_fields.document_id = pco.id AND pco_fields.layer = 'admin_confirmed'
LEFT JOIN public.document_field_sets dl_fields
  ON dl_fields.document_id = dl.id AND dl_fields.layer = 'admin_confirmed'
LEFT JOIN LATERAL (
  SELECT started_on, ended_on, restart_on, finish_on
  FROM public.compliance_driver_availability_periods p
  WHERE p.driver_id = d.id
  ORDER BY p.started_on DESC
  LIMIT 1
) avail ON true
LEFT JOIN LATERAL (
  SELECT verified_at, result, checked_by_name
  FROM public.licence_verifications v
  WHERE v.driver_id = d.id AND v.entity_type = 'driver_phv'
  ORDER BY v.verified_at DESC
  LIMIT 1
) lv ON true
WHERE d.deleted_at IS NULL;

CREATE OR REPLACE VIEW public.admin_vehicle_register_v1
WITH (security_invoker = true) AS
SELECT
  v.id AS vehicle_id,
  v.organization_id,
  v.driver_id,
  trim(concat_ws(' ', d.first_name, d.last_name)) AS driver_name,
  v.make,
  v.model,
  v.license_plate AS registration_number,
  v.year,
  COALESCE(vr.colour, v.color_id::text) AS colour,
  COALESCE(vr.keeper_name, v5c_fields.fields->>'keeper_name') AS keeper_name,
  COALESCE(vr.keeper_address, v5c_fields.fields->>'keeper_address') AS keeper_address,
  avail.started_on AS start_date,
  avail.ceased_on AS vehicle_ceased_date,
  (mot.file_url IS NOT NULL) AS has_mot_copy,
  (ins.file_url IS NOT NULL) AS has_insurance_copy,
  (v5c.file_url IS NOT NULL) AS has_v5c_copy,
  phv.licence_number AS phv_licence_number,
  phv.issuing_authority AS phv_issuing_authority,
  phv.expiry_date AS phv_licence_expiry,
  phv_fields.fields->>'issue_date' AS phv_issue_date,
  COALESCE(ins_fields.fields->>'policy_number', ins_fields.fields->>'certificate_number') AS insurance_number,
  ins_fields.fields->>'insurance_provider' AS insurance_provider,
  ins_fields.fields->>'policy_start_date' AS insurance_start_date,
  ins.expiry_date AS insurance_expiry,
  ins_fields.fields->>'hire_and_reward' AS hire_and_reward,
  ins_fields.fields->>'covered_driver_names' AS covered_drivers,
  ins_fields.fields->>'covered_vehicle_registrations' AS covered_vehicles,
  mot_fields.fields->>'mot_test_number' AS mot_certificate_number,
  mot_fields.fields->>'test_date' AS mot_test_date,
  mot.expiry_date AS mot_expiry,
  lv.verified_at AS last_verification_at,
  lv.result AS verification_result,
  lv.checked_by_name AS verified_by_name,
  v.status AS vehicle_status
FROM public.vehicles v
JOIN public.drivers d ON d.id = v.driver_id
LEFT JOIN public.compliance_vehicle_register vr ON vr.vehicle_id = v.id
LEFT JOIN LATERAL (
  SELECT started_on, ceased_on
  FROM public.compliance_vehicle_availability_periods p
  WHERE p.vehicle_id = v.id
  ORDER BY p.started_on DESC
  LIMIT 1
) avail ON true
LEFT JOIN LATERAL (
  SELECT vd.id, vd.licence_number, vd.issuing_authority, vd.expiry_date, vd.file_url
  FROM public.vehicle_documents vd
  WHERE vd.vehicle_id = v.id AND vd.document_type = 'phv_licence'
  ORDER BY vd.created_at DESC NULLS LAST
  LIMIT 1
) phv ON true
LEFT JOIN LATERAL (
  SELECT vd.id, vd.expiry_date, vd.file_url
  FROM public.vehicle_documents vd
  WHERE vd.vehicle_id = v.id AND vd.document_type = 'insurance_certificate'
  ORDER BY vd.created_at DESC NULLS LAST
  LIMIT 1
) ins ON true
LEFT JOIN LATERAL (
  SELECT vd.id, vd.expiry_date, vd.file_url
  FROM public.vehicle_documents vd
  WHERE vd.vehicle_id = v.id AND vd.document_type = 'mot_certificate'
  ORDER BY vd.created_at DESC NULLS LAST
  LIMIT 1
) mot ON true
LEFT JOIN LATERAL (
  SELECT vd.id, vd.file_url
  FROM public.vehicle_documents vd
  WHERE vd.vehicle_id = v.id AND vd.document_type = 'v5c_logbook'
  ORDER BY vd.created_at DESC NULLS LAST
  LIMIT 1
) v5c ON true
LEFT JOIN public.document_field_sets phv_fields
  ON phv_fields.document_id = phv.id AND phv_fields.layer = 'admin_confirmed'
LEFT JOIN public.document_field_sets ins_fields
  ON ins_fields.document_id = ins.id AND ins_fields.layer = 'admin_confirmed'
LEFT JOIN public.document_field_sets mot_fields
  ON mot_fields.document_id = mot.id AND mot_fields.layer = 'admin_confirmed'
LEFT JOIN public.document_field_sets v5c_fields
  ON v5c_fields.document_id = v5c.id AND v5c_fields.layer = 'admin_confirmed'
LEFT JOIN LATERAL (
  SELECT verified_at, result, checked_by_name
  FROM public.licence_verifications x
  WHERE x.vehicle_id = v.id AND x.entity_type = 'vehicle_phv'
  ORDER BY x.verified_at DESC
  LIMIT 1
) lv ON true
WHERE v.deleted_at IS NULL
  AND d.deleted_at IS NULL;

CREATE OR REPLACE VIEW public.admin_ops_cases_v1
WITH (security_invoker = true) AS
SELECT
  c.*,
  b.reference AS booking_reference,
  trim(concat_ws(' ', d.first_name, d.last_name)) AS driver_name,
  v.license_plate AS vehicle_registration
FROM public.ops_cases c
LEFT JOIN public.bookings b ON b.id = c.booking_id
LEFT JOIN public.drivers d ON d.id = c.driver_id
LEFT JOIN public.vehicles v ON v.id = c.vehicle_id;

CREATE OR REPLACE VIEW public.admin_staff_register_v1
WITH (security_invoker = true) AS
SELECT *
FROM public.compliance_staff_register;

CREATE OR REPLACE VIEW public.admin_licence_verification_v1
WITH (security_invoker = true) AS
SELECT
  d.organization_id,
  d.id AS driver_id,
  NULL::uuid AS vehicle_id,
  trim(concat_ws(' ', d.first_name, d.last_name)) AS subject_name,
  'driver_phv'::text AS entity_type,
  pco.licence_number,
  pco.issuing_authority,
  pco.expiry_date,
  lv.result AS last_result,
  lv.verified_at AS last_verified_at,
  lv.checked_by_name,
  CASE
    WHEN pco.licence_number IS NULL THEN 'missing_number'
    WHEN pco.expiry_date IS NOT NULL AND pco.expiry_date < (timezone('Europe/London', now()))::date THEN 'expired'
    WHEN lv.result IS NULL OR lv.result = 'not_checked' THEN 'verification_required'
    ELSE 'ok'
  END AS verification_state
FROM public.drivers d
LEFT JOIN LATERAL (
  SELECT licence_number, issuing_authority, expiry_date
  FROM public.driver_documents dd
  WHERE dd.driver_id = d.id AND dd.document_type = 'pco_licence'
  ORDER BY dd.created_at DESC NULLS LAST
  LIMIT 1
) pco ON true
LEFT JOIN LATERAL (
  SELECT result, verified_at, checked_by_name
  FROM public.licence_verifications v
  WHERE v.driver_id = d.id AND v.entity_type = 'driver_phv'
  ORDER BY v.verified_at DESC
  LIMIT 1
) lv ON true
WHERE d.deleted_at IS NULL

UNION ALL

SELECT
  v.organization_id,
  v.driver_id,
  v.id AS vehicle_id,
  v.license_plate AS subject_name,
  'vehicle_phv'::text AS entity_type,
  phv.licence_number,
  phv.issuing_authority,
  phv.expiry_date,
  lv.result,
  lv.verified_at,
  lv.checked_by_name,
  CASE
    WHEN phv.licence_number IS NULL THEN 'missing_number'
    WHEN phv.expiry_date IS NOT NULL AND phv.expiry_date < (timezone('Europe/London', now()))::date THEN 'expired'
    WHEN lv.result IS NULL OR lv.result = 'not_checked' THEN 'verification_required'
    ELSE 'ok'
  END
FROM public.vehicles v
JOIN public.drivers d ON d.id = v.driver_id
LEFT JOIN LATERAL (
  SELECT licence_number, issuing_authority, expiry_date
  FROM public.vehicle_documents vd
  WHERE vd.vehicle_id = v.id AND vd.document_type = 'phv_licence'
  ORDER BY vd.created_at DESC NULLS LAST
  LIMIT 1
) phv ON true
LEFT JOIN LATERAL (
  SELECT result, verified_at, checked_by_name
  FROM public.licence_verifications x
  WHERE x.vehicle_id = v.id AND x.entity_type = 'vehicle_phv'
  ORDER BY x.verified_at DESC
  LIMIT 1
) lv ON true
WHERE v.deleted_at IS NULL AND d.deleted_at IS NULL

UNION ALL

SELECT
  d.organization_id,
  d.id,
  NULL::uuid,
  trim(concat_ws(' ', d.first_name, d.last_name)),
  'dvla'::text,
  dl.licence_number,
  'DVLA'::text,
  dl.expiry_date,
  lv.result,
  lv.verified_at,
  lv.checked_by_name,
  CASE
    WHEN dl.licence_number IS NULL THEN 'missing_number'
    WHEN dl.expiry_date IS NOT NULL AND dl.expiry_date < (timezone('Europe/London', now()))::date THEN 'expired'
    WHEN lv.result IS NULL OR lv.result = 'not_checked' THEN 'verification_required'
    ELSE 'ok'
  END
FROM public.drivers d
LEFT JOIN LATERAL (
  SELECT licence_number, expiry_date
  FROM public.driver_documents dd
  WHERE dd.driver_id = d.id AND dd.document_type = 'driving_licence'
  ORDER BY dd.created_at DESC NULLS LAST
  LIMIT 1
) dl ON true
LEFT JOIN LATERAL (
  SELECT result, verified_at, checked_by_name
  FROM public.licence_verifications v
  WHERE v.driver_id = d.id AND v.entity_type = 'dvla'
  ORDER BY v.verified_at DESC
  LIMIT 1
) lv ON true
WHERE d.deleted_at IS NULL

UNION ALL

SELECT
  v.organization_id,
  v.driver_id,
  v.id,
  v.license_plate,
  'mot'::text,
  mot.licence_number,
  'DVSA'::text,
  mot.expiry_date,
  lv.result,
  lv.verified_at,
  lv.checked_by_name,
  CASE
    WHEN mot.file_url IS NULL THEN 'missing_number'
    WHEN mot.expiry_date IS NOT NULL AND mot.expiry_date < (timezone('Europe/London', now()))::date THEN 'expired'
    WHEN lv.result IS NULL OR lv.result = 'not_checked' THEN 'verification_required'
    ELSE 'ok'
  END
FROM public.vehicles v
JOIN public.drivers d ON d.id = v.driver_id
LEFT JOIN LATERAL (
  SELECT licence_number, expiry_date, file_url
  FROM public.vehicle_documents vd
  WHERE vd.vehicle_id = v.id AND vd.document_type = 'mot_certificate'
  ORDER BY vd.created_at DESC NULLS LAST
  LIMIT 1
) mot ON true
LEFT JOIN LATERAL (
  SELECT result, verified_at, checked_by_name
  FROM public.licence_verifications x
  WHERE x.vehicle_id = v.id AND x.entity_type = 'mot'
  ORDER BY x.verified_at DESC
  LIMIT 1
) lv ON true
WHERE v.deleted_at IS NULL AND d.deleted_at IS NULL

UNION ALL

SELECT
  v.organization_id,
  v.driver_id,
  v.id,
  v.license_plate,
  'insurance'::text,
  ins.licence_number,
  NULL::text,
  ins.expiry_date,
  lv.result,
  lv.verified_at,
  lv.checked_by_name,
  CASE
    WHEN ins.file_url IS NULL THEN 'missing_number'
    WHEN ins.expiry_date IS NOT NULL AND ins.expiry_date < (timezone('Europe/London', now()))::date THEN 'expired'
    WHEN lv.result IS NULL OR lv.result = 'not_checked' THEN 'verification_required'
    ELSE 'ok'
  END
FROM public.vehicles v
JOIN public.drivers d ON d.id = v.driver_id
LEFT JOIN LATERAL (
  SELECT licence_number, expiry_date, file_url
  FROM public.vehicle_documents vd
  WHERE vd.vehicle_id = v.id AND vd.document_type = 'insurance_certificate'
  ORDER BY vd.created_at DESC NULLS LAST
  LIMIT 1
) ins ON true
LEFT JOIN LATERAL (
  SELECT result, verified_at, checked_by_name
  FROM public.licence_verifications x
  WHERE x.vehicle_id = v.id AND x.entity_type = 'insurance'
  ORDER BY x.verified_at DESC
  LIMIT 1
) lv ON true
WHERE v.deleted_at IS NULL AND d.deleted_at IS NULL;

CREATE OR REPLACE VIEW public.admin_booking_register_v1
WITH (security_invoker = true) AS
SELECT
  b.id AS booking_id,
  b.organization_id,
  b.reference AS booking_reference,
  COALESCE(s.accepted_by_name, 'Not recorded') AS person_accepting_booking,
  COALESCE(s.booked_at, b.created_at) AS date_of_booking,
  COALESCE(s.journey_at, b.start_at, b.scheduled_at) AS date_of_journey,
  COALESCE(s.customer_name, trim(concat_ws(' ', b.customer_first_name, b.customer_last_name))) AS customer_name,
  COALESCE(s.customer_phone, b.customer_phone) AS telephone_number,
  COALESCE(s.pickup_address, b.pickup_address) AS place_of_collection,
  COALESCE(s.destination_address, b.dropoff_address) AS main_destination,
  s.destination_postcode,
  COALESCE(s.fare_quoted_pence, b.display_price_pence) AS fare_quoted_pence,
  COALESCE(s.dispatched_by_name, 'Not recorded') AS person_dispatching_booking,
  COALESCE(s.driver_full_name, b.driver_name) AS driver_full_name,
  s.driver_phv_licence_number,
  COALESCE(s.vehicle_registration, b.vehicle_plate) AS vehicle_registration,
  s.subcontract_operator_licence,
  s.subcontract_operator_name,
  s.driver_licensing_authority,
  s.vehicle_licensing_authority,
  s.vehicle_phv_licence_number,
  COALESCE(s.booking_source, b.source) AS booking_source,
  COALESCE(s.booking_status, b.status::text) AS booking_status,
  s.operating_centre,
  (s.id IS NOT NULL) AS has_snapshot,
  b.assigned_driver_id,
  b.assigned_vehicle_id
FROM public.admin_booking_list b
LEFT JOIN public.booking_journey_snapshots s ON s.booking_id = b.id
WHERE b.deleted_at IS NULL;

CREATE OR REPLACE VIEW public.admin_fleet_capacity_v1
WITH (security_invoker = true) AS
SELECT
  d.organization_id,
  count(*) FILTER (WHERE d.deleted_at IS NULL) AS registered_drivers,
  count(*) FILTER (WHERE d.deleted_at IS NULL AND d.is_approved) AS approved_drivers,
  count(*) FILTER (WHERE d.deleted_at IS NULL AND d.online_status = 'online') AS online_drivers,
  count(*) FILTER (WHERE d.deleted_at IS NULL AND c.can_receive_jobs) AS eligible_drivers,
  (
    SELECT count(*)
    FROM public.compliance_vehicle_availability_periods p
    JOIN public.vehicles v ON v.id = p.vehicle_id
    WHERE v.organization_id = d.organization_id
      AND v.deleted_at IS NULL
      AND p.started_on <= (timezone('Europe/London', now()))::date
      AND (p.ceased_on IS NULL OR p.ceased_on >= (timezone('Europe/London', now()))::date)
  ) AS tfl_available_vehicles,
  COALESCE(op.licensed_capacity, 10) AS licensed_capacity
FROM public.drivers d
LEFT JOIN public.driver_compliance_v3 c ON c.driver_id = d.id
LEFT JOIN public.compliance_operator_profile op ON op.organization_id = d.organization_id
GROUP BY d.organization_id, op.licensed_capacity;

CREATE OR REPLACE VIEW public.admin_compliance_overview_v1
WITH (security_invoker = true) AS
SELECT
  d.organization_id,
  count(*) FILTER (WHERE d.deleted_at IS NULL) AS drivers,
  count(*) FILTER (WHERE d.deleted_at IS NULL AND c.can_receive_jobs) AS ready_drivers,
  count(*) FILTER (WHERE d.deleted_at IS NULL AND c.compliance_status = 'expired') AS expired_drivers,
  (
    SELECT count(*) FROM public.ops_cases oc
    WHERE oc.organization_id = d.organization_id
      AND oc.case_kind IN ('complaint', 'compliment')
      AND oc.status NOT IN ('Resolved', 'Closed')
  ) AS open_complaints,
  (
    SELECT count(*) FROM public.ops_cases oc
    WHERE oc.organization_id = d.organization_id
      AND oc.case_kind IN ('lost_item', 'found_item')
      AND oc.status NOT IN ('Returned', 'Disposed', 'Unclaimed')
  ) AS open_lost_found,
  (
    SELECT count(*) FROM public.ops_cases oc
    WHERE oc.organization_id = d.organization_id
      AND oc.case_kind = 'incident'
      AND oc.status NOT IN ('Resolved', 'Closed')
  ) AS open_incidents,
  (
    SELECT count(*) FROM public.admin_licence_verification_v1 v
    WHERE v.organization_id = d.organization_id
      AND v.verification_state <> 'ok'
  ) AS verification_open
FROM public.drivers d
LEFT JOIN public.driver_compliance_v3 c ON c.driver_id = d.id
GROUP BY d.organization_id;

CREATE OR REPLACE VIEW public.admin_report_history_v1
WITH (security_invoker = true) AS
SELECT *
FROM public.report_versions;

-- RLS
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'compliance_operator_profile',
    'compliance_driver_register',
    'compliance_driver_availability_periods',
    'compliance_vehicle_register',
    'compliance_vehicle_availability_periods',
    'compliance_staff_register',
    'ops_reference_counters',
    'ops_cases',
    'ops_case_events',
    'ops_case_attachments',
    'booking_journey_snapshots',
    'licence_verifications',
    'compliance_subcontractors',
    'compliance_subcontracted_bookings',
    'operator_compliance_items',
    'operator_inspections',
    'report_versions'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS staff_select_%I ON public.%I', t, t);
    EXECUTE format(
      'CREATE POLICY staff_select_%I ON public.%I FOR SELECT TO authenticated USING (public.can_review_organization_documents(organization_id))',
      t, t
    );
    EXECUTE format('DROP POLICY IF EXISTS staff_write_%I ON public.%I', t, t);
    EXECUTE format(
      'CREATE POLICY staff_write_%I ON public.%I FOR INSERT TO authenticated WITH CHECK (public.can_review_organization_documents(organization_id))',
      t, t
    );
    EXECUTE format('DROP POLICY IF EXISTS staff_update_%I ON public.%I', t, t);
    EXECUTE format(
      'CREATE POLICY staff_update_%I ON public.%I FOR UPDATE TO authenticated USING (public.can_review_organization_documents(organization_id)) WITH CHECK (public.can_review_organization_documents(organization_id))',
      t, t
    );
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC, anon', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE ON TABLE public.%I TO authenticated, service_role', t);
  END LOOP;
END $$;

GRANT EXECUTE ON FUNCTION public.next_ops_reference(uuid, text) TO authenticated, service_role;

GRANT SELECT ON public.admin_driver_register_v1 TO authenticated, service_role;
GRANT SELECT ON public.admin_vehicle_register_v1 TO authenticated, service_role;
GRANT SELECT ON public.admin_ops_cases_v1 TO authenticated, service_role;
GRANT SELECT ON public.admin_staff_register_v1 TO authenticated, service_role;
GRANT SELECT ON public.admin_licence_verification_v1 TO authenticated, service_role;
GRANT SELECT ON public.admin_booking_register_v1 TO authenticated, service_role;
GRANT SELECT ON public.admin_fleet_capacity_v1 TO authenticated, service_role;
GRANT SELECT ON public.admin_compliance_overview_v1 TO authenticated, service_role;
GRANT SELECT ON public.admin_report_history_v1 TO authenticated, service_role;
