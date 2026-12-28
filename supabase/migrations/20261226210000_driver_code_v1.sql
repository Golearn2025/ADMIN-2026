-- Permanent driver_code (VL-00001).
-- Additive. Owner authorized production apply for Step 1D.
-- Preserves drivers.id UUID primary keys and all existing foreign keys.
--
-- Rollback:
--   DROP TRIGGER IF EXISTS trg_assign_driver_code ON public.drivers;
--   DROP TRIGGER IF EXISTS trg_protect_driver_code ON public.drivers;
--   DROP FUNCTION IF EXISTS public.assign_driver_code();
--   DROP FUNCTION IF EXISTS public.protect_driver_code();
--   DROP FUNCTION IF EXISTS public.format_driver_code(bigint);
--   DROP INDEX IF EXISTS public.drivers_driver_code_key;
--   ALTER TABLE public.drivers DROP COLUMN IF EXISTS driver_code;
--   DROP SEQUENCE IF EXISTS public.driver_code_seq;

CREATE SEQUENCE IF NOT EXISTS public.driver_code_seq
  AS bigint
  START WITH 1
  INCREMENT BY 1
  MINVALUE 1
  NO MAXVALUE
  CACHE 1;

CREATE OR REPLACE FUNCTION public.format_driver_code(n bigint)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT 'VL-' || CASE
    WHEN n < 100000 THEN lpad(n::text, 5, '0')
    ELSE n::text
  END;
$$;

ALTER TABLE public.drivers
  ADD COLUMN IF NOT EXISTS driver_code text;

-- Block concurrent inserts while chronological codes are assigned.
LOCK TABLE public.drivers IN SHARE ROW EXCLUSIVE MODE;

-- Chronological backfill. UUID id is the stable tie-breaker.
WITH ordered AS (
  SELECT
    id,
    row_number() OVER (ORDER BY created_at ASC, id ASC) AS n
  FROM public.drivers
)
UPDATE public.drivers d
SET driver_code = public.format_driver_code(ordered.n)
FROM ordered
WHERE d.id = ordered.id
  AND d.driver_code IS NULL;

SELECT setval(
  'public.driver_code_seq',
  GREATEST(COALESCE((SELECT MAX(
    NULLIF(regexp_replace(driver_code, '^VL-', ''), '')::bigint
  ) FROM public.drivers WHERE driver_code ~ '^VL-[0-9]+$'), 1), 1),
  true
);

CREATE UNIQUE INDEX IF NOT EXISTS drivers_driver_code_key
  ON public.drivers (driver_code);

ALTER TABLE public.drivers
  ALTER COLUMN driver_code SET NOT NULL;

CREATE OR REPLACE FUNCTION public.assign_driver_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Always assign from the sequence. Client-supplied values are ignored.
  NEW.driver_code := public.format_driver_code(nextval('public.driver_code_seq'));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_assign_driver_code ON public.drivers;
CREATE TRIGGER trg_assign_driver_code
BEFORE INSERT ON public.drivers
FOR EACH ROW
EXECUTE FUNCTION public.assign_driver_code();

CREATE OR REPLACE FUNCTION public.protect_driver_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.driver_code IS DISTINCT FROM OLD.driver_code THEN
    RAISE EXCEPTION 'driver_code is immutable'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_driver_code ON public.drivers;
CREATE TRIGGER trg_protect_driver_code
BEFORE UPDATE OF driver_code ON public.drivers
FOR EACH ROW
EXECUTE FUNCTION public.protect_driver_code();

REVOKE ALL ON FUNCTION public.assign_driver_code() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_driver_code() FROM PUBLIC, anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.driver_code_seq TO postgres, service_role;

COMMENT ON COLUMN public.drivers.driver_code IS
  'Permanent unique driver code. Immutable. Never reused. UUID id remains the relational key.';
