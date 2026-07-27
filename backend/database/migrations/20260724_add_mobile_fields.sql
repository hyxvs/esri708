ALTER TABLE facilities ADD COLUMN IF NOT EXISTS beds INTEGER;

ALTER TABLE fences ADD COLUMN IF NOT EXISTS center_lng DOUBLE PRECISION;
ALTER TABLE fences ADD COLUMN IF NOT EXISTS center_lat DOUBLE PRECISION;

UPDATE fences SET center_lng = lng, center_lat = lat WHERE center_lng IS NULL;

ALTER TABLE fences ALTER COLUMN center_lng SET NOT NULL;
ALTER TABLE fences ALTER COLUMN center_lat SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_fences_center ON fences(center_lng, center_lat);

ALTER TABLE family_members ADD COLUMN IF NOT EXISTS relation VARCHAR(100);

UPDATE family_members SET relation = relationship WHERE relation IS NULL;