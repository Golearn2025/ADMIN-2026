-- EQE and EQS stay Executive. Luxury remains S-Class and 7 Series.
UPDATE vehicle_model_catalog
SET category_id = 'executive',
    updated_at = now()
WHERE id = 'mercedes-eqs';

INSERT INTO vehicle_model_catalog (id, label, category_id, is_active)
VALUES ('mercedes-eqe', 'Mercedes EQE', 'executive', true)
ON CONFLICT (id) DO UPDATE
SET label = EXCLUDED.label,
    category_id = 'executive',
    is_active = true,
    updated_at = now();

UPDATE vehicle_models
SET category_id = 'executive'
WHERE id IN ('mercedes-eqe', 'mercedes-eqs');

UPDATE vehicles
SET category_id = 'executive',
    updated_at = now()
WHERE deleted_at IS NULL
  AND model_id IN ('mercedes-eqe', 'mercedes-eqs')
  AND category_id IS DISTINCT FROM 'executive';
