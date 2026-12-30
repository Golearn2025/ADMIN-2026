-- Phase 4 prepared migration. DO NOT APPLY without separate authorisation.
-- Backward-compatible vehicle photo slots and optional profile columns.
-- Existing interior_front / interior_rear rows are preserved and are not relabelled as side.

ALTER TABLE public.drivers
  ADD COLUMN IF NOT EXISTS middle_name text;

ALTER TABLE public.driver_profile_extended
  ADD COLUMN IF NOT EXISTS middle_names text;

INSERT INTO public.required_documents (organization_id, entity_type, document_type, requirement_level)
SELECT o.id, 'vehicle', slot.document_type, 'optional'
FROM public.organizations o
CROSS JOIN (
  VALUES
    ('vehicle_photo_exterior_side'),
    ('vehicle_photo_interior')
) AS slot(document_type)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.required_documents rd
  WHERE rd.organization_id = o.id
    AND rd.entity_type = 'vehicle'
    AND rd.document_type = slot.document_type
);

-- Keep legacy interior slots. Do not rewrite existing document_type values.
