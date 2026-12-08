ALTER TABLE devices
    ADD COLUMN IF NOT EXISTS home_location_text TEXT;

UPDATE devices d
SET home_location_text = l.name
FROM locations l
WHERE d.home_location_id = l.id
  AND d.home_location_text IS NULL;

ALTER TABLE devices
    DROP COLUMN IF EXISTS serial_number,
    DROP COLUMN IF EXISTS manufactured_at;
