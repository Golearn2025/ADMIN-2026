-- Effective-dated vehicle age policy.
-- Until 31 Dec 2026: accepted years = current London year-3 .. current London year (2023-2026 in 2026).
-- From 1 Jan 2027: four-calendar-year lookback (2023-2027 in 2027; 2024-2028 in 2028).
-- Do not apply this migration to production without separate authorization.

ALTER TABLE vehicles
  ADD COLUMN IF NOT EXISTS first_registration_date date;

COMMENT ON COLUMN vehicles.year IS
  'Declared vehicle year. Not silently treated as V5C first registration date.';
COMMENT ON COLUMN vehicles.first_registration_date IS
  'V5C date of first registration, stored separately from declared vehicle year.';

CREATE OR REPLACE FUNCTION public.vl_london_calendar_year(p_as_of timestamptz DEFAULT now())
RETURNS integer
LANGUAGE sql
STABLE
AS $$
  SELECT EXTRACT(YEAR FROM (p_as_of AT TIME ZONE 'Europe/London'))::integer;
$$;

CREATE OR REPLACE FUNCTION public.vl_vehicle_year_lookback(p_as_of timestamptz DEFAULT now())
RETURNS integer
LANGUAGE sql
STABLE
AS $$
  SELECT CASE
    WHEN public.vl_london_calendar_year(p_as_of) >= 2027 THEN 4
    ELSE 3
  END;
$$;

CREATE OR REPLACE FUNCTION public.vl_min_accepted_vehicle_year(p_as_of timestamptz DEFAULT now())
RETURNS integer
LANGUAGE sql
STABLE
AS $$
  SELECT public.vl_london_calendar_year(p_as_of) - public.vl_vehicle_year_lookback(p_as_of);
$$;

CREATE OR REPLACE FUNCTION public.vl_max_accepted_vehicle_year(p_as_of timestamptz DEFAULT now())
RETURNS integer
LANGUAGE sql
STABLE
AS $$
  SELECT public.vl_london_calendar_year(p_as_of);
$$;

CREATE OR REPLACE FUNCTION public.vl_effective_max_age_years(p_as_of timestamptz DEFAULT now())
RETURNS integer
LANGUAGE sql
STABLE
AS $$
  SELECT public.vl_vehicle_year_lookback(p_as_of);
$$;

CREATE OR REPLACE FUNCTION public.vl_is_accepted_vehicle_year(p_year integer, p_as_of timestamptz DEFAULT now())
RETURNS boolean
LANGUAGE sql
STABLE
AS $$
  SELECT p_year IS NOT NULL
    AND p_year >= public.vl_min_accepted_vehicle_year(p_as_of)
    AND p_year <= public.vl_max_accepted_vehicle_year(p_as_of);
$$;

CREATE OR REPLACE FUNCTION public.vl_normalize_vehicle_color_id(p_color text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  normalized text;
BEGIN
  IF p_color IS NULL THEN
    RETURN NULL;
  END IF;
  normalized := lower(btrim(p_color));
  normalized := replace(replace(normalized, '_', ' '), '-', ' ');
  IF normalized IN ('gray', 'grey', 'dark gray', 'dark grey', 'light gray', 'light grey') THEN
    RETURN 'grey';
  END IF;
  RETURN replace(normalized, ' ', '');
END;
$$;

CREATE OR REPLACE FUNCTION public.vehicles_enforce_catalog_consistency()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  model_category text;
  normalized_color text;
BEGIN
  IF NEW.model_id IS NULL THEN
    RAISE EXCEPTION 'Vehicle model is required';
  END IF;

  SELECT m.category_id
    INTO model_category
  FROM vehicle_models m
  WHERE m.id = NEW.model_id
    AND m.is_active = true;

  IF model_category IS NULL THEN
    RAISE EXCEPTION 'Invalid or inactive vehicle model: %', NEW.model_id;
  END IF;

  NEW.category_id := model_category;

  normalized_color := public.vl_normalize_vehicle_color_id(NEW.color_id);
  IF normalized_color IS NULL THEN
    RAISE EXCEPTION 'Vehicle colour is required';
  END IF;
  NEW.color_id := normalized_color;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_vehicles_enforce_catalog_consistency ON vehicles;
CREATE TRIGGER trg_vehicles_enforce_catalog_consistency
BEFORE INSERT OR UPDATE OF model_id, category_id, color_id
ON vehicles
FOR EACH ROW
EXECUTE FUNCTION vehicles_enforce_catalog_consistency();

CREATE OR REPLACE FUNCTION public.validate_vehicle_year()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  current_year integer := public.vl_london_calendar_year(now());
  min_year integer := public.vl_min_accepted_vehicle_year(now());
BEGIN
  IF NEW.year IS NULL THEN
    RAISE EXCEPTION 'Vehicle year is required';
  END IF;

  IF NEW.year > current_year THEN
    RAISE EXCEPTION 'Vehicle year cannot be in the future';
  END IF;

  -- Over-age vehicles must remain editable for status, assignment and deactivation.
  IF TG_OP = 'UPDATE' AND NEW.year IS NOT DISTINCT FROM OLD.year THEN
    RETURN NEW;
  END IF;

  IF NEW.year < min_year THEN
    RAISE EXCEPTION 'Vehicle year % is outside the accepted range %-%.', NEW.year, min_year, current_year;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS check_vehicle_year ON vehicles;
CREATE TRIGGER check_vehicle_year
BEFORE INSERT OR UPDATE OF year
ON vehicles
FOR EACH ROW
EXECUTE FUNCTION validate_vehicle_year();

ALTER TABLE vehicles
  DROP CONSTRAINT IF EXISTS vehicles_year_valid;

ALTER TABLE vehicles
  ADD CONSTRAINT vehicles_year_sane
  CHECK (year IS NULL OR (year >= 1990 AND year <= 2100));

CREATE OR REPLACE VIEW public.driver_app_vehicle_years AS
SELECT generate_series(
  public.vl_min_accepted_vehicle_year(now()),
  public.vl_max_accepted_vehicle_year(now())
) AS year
ORDER BY 1 DESC;

CREATE OR REPLACE VIEW public.driver_app_vehicle_catalog AS
SELECT
  m.id AS model_id,
  m.name AS model_name,
  m.category_id,
  m.max_passengers,
  m.max_luggage,
  public.vl_effective_max_age_years(now()) AS max_age_years,
  m.is_electric
FROM vehicle_models m
WHERE m.is_active = true;

CREATE OR REPLACE VIEW public.driver_app_vehicle AS
SELECT
  v.id AS vehicle_id,
  v.organization_id,
  v.driver_id,
  v.model_id AS vehicle_model_id,
  vm.name AS model_name,
  v.category_id AS vehicle_category_id,
  vcg.name AS category_name,
  v.color_id,
  vcol.name AS color_name,
  v.year,
  v.license_plate,
  v.status,
  COALESCE(v.max_passengers, vm.max_passengers) AS max_passengers,
  COALESCE(v.max_luggage, vm.max_luggage) AS max_luggage,
  public.vl_is_accepted_vehicle_year(v.year, now()) AS is_valid_year,
  CASE
    WHEN COALESCE(vd.approved_docs, 0::bigint) > 0 THEN true
    ELSE false
  END AS has_valid_documents,
  CASE
    WHEN v.status = 'active'::text
      AND v.deleted_at IS NULL
      AND public.vl_is_accepted_vehicle_year(v.year, now())
      AND COALESCE(vd.approved_docs, 0::bigint) > 0 THEN true
    ELSE false
  END AS can_receive_jobs,
  COALESCE(vm.is_electric, false) AS is_electric
FROM vehicles v
LEFT JOIN vehicle_models vm ON vm.id = v.model_id
LEFT JOIN vehicle_categories vcg ON vcg.id = v.category_id
LEFT JOIN vehicle_colors vcol ON vcol.id = v.color_id
LEFT JOIN (
  SELECT vehicle_documents.vehicle_id,
         count(*) FILTER (WHERE vehicle_documents.status = 'approved'::text) AS approved_docs
  FROM vehicle_documents
  GROUP BY vehicle_documents.vehicle_id
) vd ON vd.vehicle_id = v.id
WHERE v.deleted_at IS NULL;

GRANT EXECUTE ON FUNCTION public.vl_london_calendar_year(timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.vl_vehicle_year_lookback(timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.vl_min_accepted_vehicle_year(timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.vl_max_accepted_vehicle_year(timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.vl_effective_max_age_years(timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.vl_is_accepted_vehicle_year(integer, timestamptz) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.vl_normalize_vehicle_color_id(text) TO authenticated, service_role;
