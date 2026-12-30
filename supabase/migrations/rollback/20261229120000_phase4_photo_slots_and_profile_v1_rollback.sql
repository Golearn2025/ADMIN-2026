-- Rollback for prepared Phase 4 migration. Do not run in production without authorisation.

DELETE FROM public.required_documents
WHERE entity_type = 'vehicle'
  AND document_type IN ('vehicle_photo_exterior_side', 'vehicle_photo_interior');

ALTER TABLE public.driver_profile_extended
  DROP COLUMN IF EXISTS middle_names;

ALTER TABLE public.drivers
  DROP COLUMN IF EXISTS middle_name;
