-- Maybach S-Class is Elite, not Luxury.
INSERT INTO vehicle_models (id, category_id, name, is_active, max_passengers, max_luggage, is_electric)
VALUES ('mercedes-maybach-s-class', 'elite', 'Mercedes-Maybach S-Class', true, 3, 3, false)
ON CONFLICT (id) DO UPDATE
SET category_id = 'elite',
    name = 'Mercedes-Maybach S-Class',
    is_active = true,
    max_passengers = 3,
    max_luggage = 3,
    is_electric = false;

INSERT INTO vehicle_model_catalog (id, label, category_id, sort_order, is_active)
VALUES ('mercedes-maybach-s-class', 'Mercedes-Maybach S-Class', 'elite', 12, true)
ON CONFLICT (id) DO UPDATE
SET label = 'Mercedes-Maybach S-Class',
    category_id = 'elite',
    sort_order = 12,
    is_active = true,
    updated_at = now();
