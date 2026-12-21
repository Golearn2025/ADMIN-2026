-- Expand fleet catalog: Elite, Elite SUV, Jet Class, Sprinter.
-- Electric stays a model label. Capacity can be overridden per vehicle.

ALTER TABLE vehicle_models
  ADD COLUMN IF NOT EXISTS is_electric boolean NOT NULL DEFAULT false;

ALTER TABLE vehicles
  ADD COLUMN IF NOT EXISTS max_passengers integer,
  ADD COLUMN IF NOT EXISTS max_luggage integer;

ALTER TABLE vehicles
  DROP CONSTRAINT IF EXISTS vehicles_max_passengers_check,
  DROP CONSTRAINT IF EXISTS vehicles_max_luggage_check;

ALTER TABLE vehicles
  ADD CONSTRAINT vehicles_max_passengers_check
    CHECK (max_passengers IS NULL OR (max_passengers >= 1 AND max_passengers <= 20)),
  ADD CONSTRAINT vehicles_max_luggage_check
    CHECK (max_luggage IS NULL OR (max_luggage >= 0 AND max_luggage <= 30));

INSERT INTO vehicle_categories (id, name, is_active) VALUES
  ('elite', 'Elite', true),
  ('elite_suv', 'Elite SUV', true),
  ('jet', 'Jet Class', true),
  ('sprinter', 'Sprinter', true)
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name,
    is_active = true;

INSERT INTO vehicle_category_catalog (id, label, sort_order, is_active) VALUES
  ('executive', 'Executive', 1, true),
  ('luxury', 'Luxury', 2, true),
  ('elite', 'Elite', 3, true),
  ('suv', 'SUV', 4, true),
  ('elite_suv', 'Elite SUV', 5, true),
  ('mpv', 'MPV', 6, true),
  ('jet', 'Jet Class', 7, true),
  ('sprinter', 'Sprinter', 8, true)
ON CONFLICT (id) DO UPDATE
SET label = EXCLUDED.label,
    sort_order = EXCLUDED.sort_order,
    is_active = true,
    updated_at = now();

INSERT INTO vehicle_category_year_rules (category_id, max_age_years) VALUES
  ('executive', 3),
  ('luxury', 3),
  ('elite', 3),
  ('suv', 3),
  ('elite_suv', 3),
  ('mpv', 3),
  ('jet', 3),
  ('sprinter', 3)
ON CONFLICT (category_id) DO UPDATE
SET max_age_years = 3;

INSERT INTO vehicle_models (id, category_id, name, is_active, max_passengers, max_luggage, is_electric) VALUES
  ('bmw-5-series', 'executive', 'BMW 5 Series', true, 4, 4, false),
  ('mercedes-e-class', 'executive', 'Mercedes E-Class', true, 4, 4, false),
  ('mercedes-eqe', 'executive', 'Mercedes EQE', true, 4, 4, true),
  ('mercedes-eqs', 'executive', 'Mercedes EQS', true, 4, 4, true),
  ('bmw-i5', 'executive', 'BMW i5', true, 4, 4, true),
  ('bmw-7-series', 'luxury', 'BMW 7 Series', true, 4, 4, false),
  ('mercedes-s-class', 'luxury', 'Mercedes S-Class', true, 4, 4, false),
  ('bmw-i7', 'luxury', 'BMW i7', true, 4, 4, true),
  ('rolls-royce-ghost', 'elite', 'Rolls-Royce Ghost', true, 3, 3, false),
  ('rolls-royce-phantom', 'elite', 'Rolls-Royce Phantom', true, 3, 3, false),
  ('bentley-flying-spur', 'elite', 'Bentley Flying Spur', true, 3, 3, false),
  ('range-rover', 'suv', 'Range Rover', true, 4, 4, false),
  ('rolls-royce-cullinan', 'elite_suv', 'Rolls-Royce Cullinan', true, 4, 4, false),
  ('bentley-bentayga', 'elite_suv', 'Bentley Bentayga', true, 4, 4, false),
  ('mercedes-v-class', 'mpv', 'Mercedes V-Class', true, 7, 7, false),
  ('mercedes-eqv', 'mpv', 'Mercedes EQV', true, 7, 7, true),
  ('mercedes-jet-class', 'jet', 'Mercedes Jet Class', true, 6, 4, false),
  ('mercedes-sprinter', 'sprinter', 'Mercedes Sprinter', true, 8, 8, false)
ON CONFLICT (id) DO UPDATE
SET category_id = EXCLUDED.category_id,
    name = EXCLUDED.name,
    is_active = true,
    max_passengers = EXCLUDED.max_passengers,
    max_luggage = EXCLUDED.max_luggage,
    is_electric = EXCLUDED.is_electric;

INSERT INTO vehicle_model_catalog (id, label, category_id, sort_order, is_active) VALUES
  ('mercedes-e-class', 'Mercedes E-Class', 'executive', 1, true),
  ('bmw-5-series', 'BMW 5 Series', 'executive', 2, true),
  ('mercedes-eqe', 'Mercedes EQE', 'executive', 3, true),
  ('mercedes-eqs', 'Mercedes EQS', 'executive', 4, true),
  ('bmw-i5', 'BMW i5', 'executive', 5, true),
  ('mercedes-s-class', 'Mercedes S-Class', 'luxury', 6, true),
  ('bmw-7-series', 'BMW 7 Series', 'luxury', 7, true),
  ('bmw-i7', 'BMW i7', 'luxury', 8, true),
  ('rolls-royce-ghost', 'Rolls-Royce Ghost', 'elite', 9, true),
  ('rolls-royce-phantom', 'Rolls-Royce Phantom', 'elite', 10, true),
  ('bentley-flying-spur', 'Bentley Flying Spur', 'elite', 11, true),
  ('range-rover', 'Range Rover', 'suv', 12, true),
  ('rolls-royce-cullinan', 'Rolls-Royce Cullinan', 'elite_suv', 13, true),
  ('bentley-bentayga', 'Bentley Bentayga', 'elite_suv', 14, true),
  ('mercedes-v-class', 'Mercedes V-Class', 'mpv', 15, true),
  ('mercedes-eqv', 'Mercedes EQV', 'mpv', 16, true),
  ('mercedes-jet-class', 'Mercedes Jet Class', 'jet', 17, true),
  ('mercedes-sprinter', 'Mercedes Sprinter', 'sprinter', 18, true)
ON CONFLICT (id) DO UPDATE
SET label = EXCLUDED.label,
    category_id = EXCLUDED.category_id,
    sort_order = EXCLUDED.sort_order,
    is_active = true,
    updated_at = now();

UPDATE vehicles v
SET max_passengers = COALESCE(v.max_passengers, m.max_passengers),
    max_luggage = COALESCE(v.max_luggage, m.max_luggage),
    updated_at = now()
FROM vehicle_models m
WHERE v.model_id = m.id
  AND (v.max_passengers IS NULL OR v.max_luggage IS NULL);

CREATE OR REPLACE FUNCTION vehicles_default_capacity()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  model_passengers integer;
  model_luggage integer;
BEGIN
  SELECT m.max_passengers, m.max_luggage
    INTO model_passengers, model_luggage
  FROM vehicle_models m
  WHERE m.id = NEW.model_id;

  IF NEW.max_passengers IS NULL THEN
    NEW.max_passengers := COALESCE(model_passengers, 4);
  END IF;

  IF NEW.max_luggage IS NULL THEN
    NEW.max_luggage := COALESCE(model_luggage, 4);
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_vehicles_default_capacity ON vehicles;
CREATE TRIGGER trg_vehicles_default_capacity
BEFORE INSERT OR UPDATE OF model_id, max_passengers, max_luggage
ON vehicles
FOR EACH ROW
EXECUTE FUNCTION vehicles_default_capacity();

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
