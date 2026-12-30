-- Phase 4 prepared migration. DO NOT APPLY without separate authorisation.
-- Reuses canonical compliance_driver_register.national_insurance_number.
-- Drivers may declare only their own NINo. Full values stay out of public views.

ALTER TABLE public.compliance_driver_register
  ADD COLUMN IF NOT EXISTS national_insurance_status text,
  ADD COLUMN IF NOT EXISTS national_insurance_review_reason text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'compliance_driver_register_nino_status_chk'
  ) THEN
    ALTER TABLE public.compliance_driver_register
      ADD CONSTRAINT compliance_driver_register_nino_status_chk
      CHECK (
        national_insurance_status IS NULL
        OR national_insurance_status IN ('missing', 'declared', 'review_required')
      );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.driver_national_insurance_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id uuid NOT NULL REFERENCES public.drivers(id),
  organization_id uuid NOT NULL,
  actor_id uuid,
  actor_role text NOT NULL,
  action text NOT NULL,
  masked_value text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.driver_national_insurance_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS staff_select_driver_national_insurance_audit ON public.driver_national_insurance_audit;
CREATE POLICY staff_select_driver_national_insurance_audit
ON public.driver_national_insurance_audit FOR SELECT TO authenticated
USING (public.can_review_organization_documents(organization_id));

CREATE OR REPLACE FUNCTION public.driver_get_own_national_insurance()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_driver_id uuid;
  v_row public.compliance_driver_register%ROWTYPE;
BEGIN
  SELECT d.id INTO v_driver_id
  FROM public.drivers d
  WHERE d.deleted_at IS NULL
    AND (d.auth_user_id = auth.uid() OR d.user_id = auth.uid())
  LIMIT 1;

  IF v_driver_id IS NULL THEN
    RAISE EXCEPTION 'Driver not found';
  END IF;

  SELECT * INTO v_row
  FROM public.compliance_driver_register
  WHERE driver_id = v_driver_id;

  RETURN jsonb_build_object(
    'status', COALESCE(v_row.national_insurance_status,
      CASE WHEN v_row.national_insurance_number IS NULL OR btrim(v_row.national_insurance_number) = ''
        THEN 'missing' ELSE 'declared' END),
    'national_insurance_number', v_row.national_insurance_number,
    'review_reason', v_row.national_insurance_review_reason
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.driver_declare_national_insurance(
  p_number text,
  p_cannot_provide boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_driver public.drivers%ROWTYPE;
  v_compact text;
  v_status text;
BEGIN
  SELECT * INTO v_driver
  FROM public.drivers d
  WHERE d.deleted_at IS NULL
    AND (d.auth_user_id = auth.uid() OR d.user_id = auth.uid())
  LIMIT 1;

  IF v_driver.id IS NULL THEN
    RAISE EXCEPTION 'Driver not found';
  END IF;

  IF p_cannot_provide THEN
    v_status := 'review_required';
    v_compact := NULL;
  ELSE
    v_compact := upper(regexp_replace(COALESCE(p_number, ''), '[^A-Za-z0-9]', '', 'g'));
    IF v_compact !~ '^[A-Z]{2}[0-9]{6}[A-D]$' THEN
      RAISE EXCEPTION 'Invalid National Insurance Number format';
    END IF;
    v_status := 'declared';
  END IF;

  INSERT INTO public.compliance_driver_register (
    driver_id,
    organization_id,
    national_insurance_number,
    national_insurance_status,
    national_insurance_review_reason,
    updated_at
  ) VALUES (
    v_driver.id,
    v_driver.organization_id,
    CASE WHEN p_cannot_provide THEN NULL ELSE v_compact END,
    v_status,
    CASE WHEN p_cannot_provide THEN 'Driver cannot provide National Insurance Number' ELSE NULL END,
    now()
  )
  ON CONFLICT (driver_id) DO UPDATE
  SET
    national_insurance_number = CASE
      WHEN p_cannot_provide THEN public.compliance_driver_register.national_insurance_number
      ELSE EXCLUDED.national_insurance_number
    END,
    national_insurance_status = EXCLUDED.national_insurance_status,
    national_insurance_review_reason = EXCLUDED.national_insurance_review_reason,
    updated_at = now();

  INSERT INTO public.driver_national_insurance_audit (
    driver_id, organization_id, actor_id, actor_role, action, masked_value
  ) VALUES (
    v_driver.id,
    v_driver.organization_id,
    auth.uid(),
    'driver',
    CASE WHEN p_cannot_provide THEN 'review_requested' ELSE 'declared' END,
    CASE
      WHEN v_compact IS NULL THEN NULL
      ELSE substr(v_compact, 1, 2) || ' ** ** ** ' || right(v_compact, 1)
    END
  );

  RETURN jsonb_build_object('status', v_status);
END;
$$;

REVOKE ALL ON FUNCTION public.driver_get_own_national_insurance() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.driver_declare_national_insurance(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.driver_get_own_national_insurance() TO authenticated;
GRANT EXECUTE ON FUNCTION public.driver_declare_national_insurance(text, boolean) TO authenticated;
