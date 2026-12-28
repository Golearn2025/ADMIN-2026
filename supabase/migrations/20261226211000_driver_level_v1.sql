-- Manual internal chauffeur levels. Independent from vehicle class, rating,
-- approval, compliance, eligibility and dispatch premium waves.
-- Additive. Owner authorized production apply for Step 1D.
--
-- Rollback:
--   DROP TRIGGER IF EXISTS trg_protect_chauffeur_level ON public.drivers;
--   DROP FUNCTION IF EXISTS public.protect_chauffeur_level();
--   DROP FUNCTION IF EXISTS public.set_driver_chauffeur_level(uuid, text, text);
--   DROP FUNCTION IF EXISTS public.driver_level_actor_is_staff(uuid);
--   DROP TABLE IF EXISTS public.driver_level_history;
--   ALTER TABLE public.drivers DROP CONSTRAINT IF EXISTS drivers_chauffeur_level_check;
--   ALTER TABLE public.drivers DROP COLUMN IF EXISTS chauffeur_level;

ALTER TABLE public.drivers
  ADD COLUMN IF NOT EXISTS chauffeur_level text NOT NULL DEFAULT 'STANDARD';

ALTER TABLE public.drivers
  DROP CONSTRAINT IF EXISTS drivers_chauffeur_level_check;

ALTER TABLE public.drivers
  ADD CONSTRAINT drivers_chauffeur_level_check
  CHECK (chauffeur_level IN ('STANDARD', 'PREFERRED', 'VIP', 'ELITE'));

CREATE TABLE IF NOT EXISTS public.driver_level_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_id uuid NOT NULL REFERENCES public.drivers(id),
  organization_id uuid NOT NULL REFERENCES public.organizations(id),
  previous_level text NOT NULL,
  new_level text NOT NULL,
  changed_by uuid NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now(),
  reason text NOT NULL,
  CONSTRAINT driver_level_history_previous_check
    CHECK (previous_level IN ('STANDARD', 'PREFERRED', 'VIP', 'ELITE')),
  CONSTRAINT driver_level_history_new_check
    CHECK (new_level IN ('STANDARD', 'PREFERRED', 'VIP', 'ELITE'))
);

CREATE INDEX IF NOT EXISTS idx_driver_level_history_driver
  ON public.driver_level_history (driver_id, changed_at DESC);

ALTER TABLE public.driver_level_history ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.driver_level_actor_is_staff(p_org uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    COALESCE(public.get_user_super_admin_status(auth.uid()), false)
    OR COALESCE(public.has_org_role(p_org, ARRAY['root', 'owner', 'admin']), false);
$$;

DROP POLICY IF EXISTS driver_level_history_staff_select ON public.driver_level_history;
CREATE POLICY driver_level_history_staff_select
  ON public.driver_level_history
  FOR SELECT
  TO authenticated
  USING (public.driver_level_actor_is_staff(organization_id));

DROP POLICY IF EXISTS driver_level_history_staff_insert ON public.driver_level_history;
CREATE POLICY driver_level_history_staff_insert
  ON public.driver_level_history
  FOR INSERT
  TO authenticated
  WITH CHECK (public.driver_level_actor_is_staff(organization_id));

CREATE OR REPLACE FUNCTION public.set_driver_chauffeur_level(
  p_driver_id uuid,
  p_new_level text,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_driver public.drivers%ROWTYPE;
  v_level text := upper(btrim(p_new_level));
  v_reason text := btrim(p_reason);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;
  IF v_level NOT IN ('STANDARD', 'PREFERRED', 'VIP', 'ELITE') THEN
    RAISE EXCEPTION 'Invalid driver level' USING ERRCODE = '22023';
  END IF;
  IF v_reason IS NULL OR v_reason = '' THEN
    RAISE EXCEPTION 'Reason is required' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_driver
  FROM public.drivers
  WHERE id = p_driver_id
    AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Driver not found' USING ERRCODE = 'P0002';
  END IF;
  IF NOT public.driver_level_actor_is_staff(v_driver.organization_id) THEN
    RAISE EXCEPTION 'Not allowed to change driver level' USING ERRCODE = '42501';
  END IF;

  IF v_driver.chauffeur_level = v_level THEN
    RETURN jsonb_build_object('ok', true, 'unchanged', true, 'level', v_level);
  END IF;

  PERFORM set_config('vl.allow_level_change', '1', true);

  UPDATE public.drivers
  SET chauffeur_level = v_level,
      updated_at = now()
  WHERE id = p_driver_id;

  INSERT INTO public.driver_level_history (
    driver_id, organization_id, previous_level, new_level, changed_by, reason
  ) VALUES (
    p_driver_id, v_driver.organization_id, v_driver.chauffeur_level, v_level, auth.uid(), v_reason
  );

  RETURN jsonb_build_object(
    'ok', true,
    'previous_level', v_driver.chauffeur_level,
    'new_level', v_level
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.protect_chauffeur_level()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.chauffeur_level IS DISTINCT FROM OLD.chauffeur_level THEN
    IF current_setting('vl.allow_level_change', true) IS DISTINCT FROM '1' THEN
      RAISE EXCEPTION 'chauffeur_level can only be changed through set_driver_chauffeur_level'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_chauffeur_level ON public.drivers;
CREATE TRIGGER trg_protect_chauffeur_level
BEFORE UPDATE OF chauffeur_level ON public.drivers
FOR EACH ROW
EXECUTE FUNCTION public.protect_chauffeur_level();

REVOKE ALL ON FUNCTION public.protect_chauffeur_level() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.driver_level_actor_is_staff(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_driver_chauffeur_level(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.driver_level_actor_is_staff(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_driver_chauffeur_level(uuid, text, text) TO authenticated, service_role;
GRANT SELECT ON public.driver_level_history TO authenticated, service_role;

COMMENT ON COLUMN public.drivers.chauffeur_level IS
  'Manual internal chauffeur level. Independent from vehicle category, rating, approval, compliance and eligibility.';
