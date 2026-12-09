ALTER TABLE beneficiaries
    ADD COLUMN IF NOT EXISTS placement_achieved_at TIMESTAMPTZ;

UPDATE beneficiaries
SET placement_achieved_at = CURRENT_TIMESTAMP
WHERE placement_achieved_at IS NULL
  AND lower(trim(coalesce(placement_status, ''))) = ANY (
    ARRAY['placed', 'successfully placed', 'successfully_placed', 'employed', 'hired']
  );
