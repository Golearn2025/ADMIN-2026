-- Driver-level review queue for Admin. Additive view only.
-- Does not change Driver App views, eligibility, GPS, or storage buckets.

CREATE OR REPLACE VIEW public.admin_driver_review_queue_v1
WITH (security_invoker = true) AS
SELECT
  d.id AS driver_id,
  d.organization_id,
  trim(concat_ws(' ', d.first_name, d.last_name)) AS driver_name,
  d.status AS driver_status,
  d.is_active,
  d.is_approved,
  COALESCE(c.can_receive_jobs, false) AS can_receive_jobs,
  COALESCE(c.compliance_status, 'missing') AS compliance_status,
  pco.issuing_authority AS driver_licence_authority,
  pco.licence_number AS driver_licence_number,
  pco.status AS driver_licence_status,
  phv.issuing_authority AS vehicle_licence_authority,
  phv.licence_number AS vehicle_licence_number,
  phv.status AS vehicle_licence_status,
  COALESCE(docs.uploaded_docs, 0) AS uploaded_docs,
  COALESCE(docs.needs_review_docs, 0) AS needs_review_docs,
  COALESCE(docs.mismatch_docs, 0) AS mismatch_docs,
  COALESCE(docs.expired_docs, 0) AS expired_docs
FROM public.drivers d
LEFT JOIN public.driver_compliance_v3 c
  ON c.driver_id = d.id
LEFT JOIN LATERAL (
  SELECT dd.issuing_authority, dd.licence_number, dd.status
  FROM public.driver_documents dd
  WHERE dd.driver_id = d.id
    AND dd.document_type = 'pco_licence'
    AND dd.file_url IS NOT NULL
  ORDER BY dd.updated_at DESC NULLS LAST, dd.created_at DESC
  LIMIT 1
) pco ON true
LEFT JOIN LATERAL (
  SELECT vd.issuing_authority, vd.licence_number, vd.status
  FROM public.vehicles v
  JOIN public.vehicle_documents vd ON vd.vehicle_id = v.id
  WHERE v.driver_id = d.id
    AND v.deleted_at IS NULL
    AND vd.document_type = 'phv_licence'
    AND vd.file_url IS NOT NULL
  ORDER BY CASE WHEN v.status = 'active' THEN 0 ELSE 1 END,
           vd.updated_at DESC NULLS LAST,
           vd.created_at DESC
  LIMIT 1
) phv ON true
LEFT JOIN LATERAL (
  SELECT
    count(*)::integer AS uploaded_docs,
    count(*) FILTER (
      WHERE e.extracted_count > 0 AND e.admin_confirmed = false
    )::integer AS needs_review_docs,
    count(*) FILTER (WHERE e.mismatch_count > 0)::integer AS mismatch_docs,
    count(*) FILTER (WHERE e.expiry_state = 'expired')::integer AS expired_docs
  FROM public.admin_document_extraction_v1 e
  WHERE e.driver_id = d.id
) docs ON true
WHERE d.deleted_at IS NULL;

REVOKE ALL ON TABLE public.admin_driver_review_queue_v1 FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.admin_driver_review_queue_v1 TO authenticated, service_role;
