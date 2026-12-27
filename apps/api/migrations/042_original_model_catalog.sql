BEGIN;
-- Nullable provenance preserves the original shape/fingerprint of older models.
ALTER TABLE evlab.models ADD COLUMN catalog_provenance jsonb;
ALTER TABLE evlab.models ADD CONSTRAINT model_catalog_provenance_object CHECK(catalog_provenance IS NULL OR jsonb_typeof(catalog_provenance)='object');
COMMIT;
