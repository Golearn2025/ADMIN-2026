-- Automatic document review queue. Driver App uploads stay unchanged;
-- any new or replaced file is queued for server-side OCR review.

CREATE TABLE IF NOT EXISTS public.document_auto_review_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL,
  driver_id uuid NOT NULL REFERENCES public.drivers(id),
  vehicle_id uuid REFERENCES public.vehicles(id),
  document_id uuid NOT NULL,
  entity_type text NOT NULL CHECK (entity_type IN ('driver_document', 'vehicle_document')),
  document_type text NOT NULL,
  file_url text,
  status text NOT NULL CHECK (status IN ('queued', 'processing', 'approved', 'manual', 'skipped', 'failed')),
  reason text,
  attempts integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  CONSTRAINT document_auto_review_jobs_document_uidx UNIQUE (entity_type, document_id)
);

CREATE INDEX IF NOT EXISTS document_auto_review_jobs_status_idx
  ON public.document_auto_review_jobs (status, updated_at);

CREATE INDEX IF NOT EXISTS document_auto_review_jobs_driver_idx
  ON public.document_auto_review_jobs (driver_id, updated_at DESC);

ALTER TABLE public.document_auto_review_jobs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS staff_select_document_auto_review_jobs ON public.document_auto_review_jobs;
CREATE POLICY staff_select_document_auto_review_jobs
ON public.document_auto_review_jobs
FOR SELECT
TO authenticated
USING (public.can_review_organization_documents(organization_id));

REVOKE ALL ON TABLE public.document_auto_review_jobs FROM PUBLIC, anon;
GRANT SELECT ON TABLE public.document_auto_review_jobs TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.document_auto_review_jobs TO service_role;

CREATE OR REPLACE FUNCTION public.enqueue_document_auto_review()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_driver_id uuid;
  v_vehicle_id uuid;
  v_org uuid;
  v_entity text;
BEGIN
  IF NEW.file_url IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.file_url IS NOT DISTINCT FROM OLD.file_url THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'driver_documents' THEN
    v_entity := 'driver_document';
    v_driver_id := NEW.driver_id;
    v_vehicle_id := NULL;
    SELECT d.organization_id INTO v_org
    FROM public.drivers d
    WHERE d.id = NEW.driver_id;
  ELSE
    v_entity := 'vehicle_document';
    v_vehicle_id := NEW.vehicle_id;
    SELECT v.driver_id, v.organization_id
      INTO v_driver_id, v_org
    FROM public.vehicles v
    WHERE v.id = NEW.vehicle_id;
  END IF;

  IF v_driver_id IS NULL OR v_org IS NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.document_auto_review_jobs (
    organization_id,
    driver_id,
    vehicle_id,
    document_id,
    entity_type,
    document_type,
    file_url,
    status,
    reason,
    attempts,
    updated_at,
    finished_at
  )
  VALUES (
    v_org,
    v_driver_id,
    v_vehicle_id,
    NEW.id,
    v_entity,
    NEW.document_type,
    NEW.file_url,
    'queued',
    NULL,
    0,
    now(),
    NULL
  )
  ON CONFLICT (entity_type, document_id) DO UPDATE
  SET
    organization_id = EXCLUDED.organization_id,
    driver_id = EXCLUDED.driver_id,
    vehicle_id = EXCLUDED.vehicle_id,
    document_type = EXCLUDED.document_type,
    file_url = EXCLUDED.file_url,
    status = 'queued',
    reason = NULL,
    attempts = 0,
    updated_at = now(),
    finished_at = NULL;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enqueue_driver_document_auto_review ON public.driver_documents;
CREATE TRIGGER trg_enqueue_driver_document_auto_review
AFTER INSERT OR UPDATE OF file_url ON public.driver_documents
FOR EACH ROW
EXECUTE FUNCTION public.enqueue_document_auto_review();

DROP TRIGGER IF EXISTS trg_enqueue_vehicle_document_auto_review ON public.vehicle_documents;
CREATE TRIGGER trg_enqueue_vehicle_document_auto_review
AFTER INSERT OR UPDATE OF file_url ON public.vehicle_documents
FOR EACH ROW
EXECUTE FUNCTION public.enqueue_document_auto_review();

REVOKE ALL ON FUNCTION public.enqueue_document_auto_review() FROM PUBLIC, anon;
