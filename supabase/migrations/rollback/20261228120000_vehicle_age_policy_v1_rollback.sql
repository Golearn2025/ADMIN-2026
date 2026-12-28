-- Rollback for 20261228120000_vehicle_age_policy_v1.sql
-- Restores the previous year-3 enforcement. Do not run in production without authorization.

DROP TRIGGER IF EXISTS trg_vehicles_enforce_catalog_consistency ON vehicles;
DROP FUNCTION IF EXISTS public.vehicles_enforce_catalog_consistency();

CREATE OR REPLACE FUNCTION public.validate_vehicle_year()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
  max_age integer;
  current_year integer := EXTRACT(YEAR FROM NOW());
BEGIN
  IF NEW.year > current_year THEN
    RAISE EXCEPTION 'Vehicle year cannot be in the future';
  END IF;

  SELECT max_age_years INTO max_age
  FROM vehicle_category_year_rules
  WHERE category_id = NEW.category_id;

  IF max_age IS NULL THEN
    RAISE EXCEPTION 'No year rule defined for category: %', NEW.category_id;
  END IF;

  IF NEW.year < current_year - max_age THEN
    RAISE EXCEPTION 'Vehicle too old for category';
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS check_vehicle_year ON vehicles;
CREATE TRIGGER check_vehicle_year
BEFORE INSERT OR UPDATE ON public.vehicles
FOR EACH ROW
EXECUTE FUNCTION validate_vehicle_year();

ALTER TABLE vehicles DROP CONSTRAINT IF EXISTS vehicles_year_sane;
ALTER TABLE vehicles DROP CONSTRAINT IF EXISTS vehicles_year_valid;
ALTER TABLE vehicles
  ADD CONSTRAINT vehicles_year_valid
  CHECK ((year >= ((EXTRACT(year FROM now()))::integer - 3)));

CREATE OR REPLACE VIEW public.driver_app_vehicle_years AS
SELECT generate_series(
  EXTRACT(year FROM now())::integer - 3,
  EXTRACT(year FROM now())::integer
) AS year
ORDER BY 1 DESC;

CREATE OR REPLACE VIEW public.driver_app_vehicle_catalog AS
SELECT
  m.id AS model_id,
  m.name AS model_name,
  m.category_id,
  m.max_passengers,
  m.max_luggage,
  y.max_age_years,
  m.is_electric
FROM vehicle_models m
LEFT JOIN vehicle_category_year_rules y ON y.category_id = m.category_id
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
  CASE
    WHEN v.year::numeric >= (EXTRACT(year FROM now()) - COALESCE(vyr.max_age_years, 3)::numeric) THEN true
    ELSE false
  END AS is_valid_year,
  CASE
    WHEN COALESCE(vd.approved_docs, 0::bigint) > 0 THEN true
    ELSE false
  END AS has_valid_documents,
  CASE
    WHEN v.status = 'active'::text
      AND v.deleted_at IS NULL
      AND v.year::numeric >= (EXTRACT(year FROM now()) - COALESCE(vyr.max_age_years, 3)::numeric)
      AND COALESCE(vd.approved_docs, 0::bigint) > 0 THEN true
    ELSE false
  END AS can_receive_jobs,
  COALESCE(vm.is_electric, false) AS is_electric
FROM vehicles v
LEFT JOIN vehicle_models vm ON vm.id = v.model_id
LEFT JOIN vehicle_categories vcg ON vcg.id = v.category_id
LEFT JOIN vehicle_colors vcol ON vcol.id = v.color_id
LEFT JOIN vehicle_category_year_rules vyr ON vyr.category_id = v.category_id
LEFT JOIN (
  SELECT vehicle_documents.vehicle_id,
         count(*) FILTER (WHERE vehicle_documents.status = 'approved'::text) AS approved_docs
  FROM vehicle_documents
  GROUP BY vehicle_documents.vehicle_id
) vd ON vd.vehicle_id = v.id
WHERE v.deleted_at IS NULL;

DROP FUNCTION IF EXISTS public.vl_is_accepted_vehicle_year(integer, timestamptz);
DROP FUNCTION IF EXISTS public.vl_effective_max_age_years(timestamptz);
DROP FUNCTION IF EXISTS public.vl_max_accepted_vehicle_year(timestamptz);
DROP FUNCTION IF EXISTS public.vl_min_accepted_vehicle_year(timestamptz);
DROP FUNCTION IF EXISTS public.vl_vehicle_year_lookback(timestamptz);
DROP FUNCTION IF EXISTS public.vl_london_calendar_year(timestamptz);
DROP FUNCTION IF EXISTS public.vl_normalize_vehicle_color_id(text);

ALTER TABLE vehicles DROP COLUMN IF EXISTS first_registration_date;
