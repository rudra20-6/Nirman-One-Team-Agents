CREATE TABLE IF NOT EXISTS beneficiaries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name TEXT NOT NULL CHECK (length(trim(full_name)) > 0),
    age INTEGER CHECK (age IS NULL OR age BETWEEN 0 AND 150),
    gender TEXT,
    location TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE beneficiaries
    ADD COLUMN IF NOT EXISTS age INTEGER CHECK (age IS NULL OR age BETWEEN 0 AND 150),
    ADD COLUMN IF NOT EXISTS gender TEXT,
    ADD COLUMN IF NOT EXISTS location TEXT,
    ADD COLUMN IF NOT EXISTS date_of_birth DATE,
    ADD COLUMN IF NOT EXISTS phone_number TEXT,
    ADD COLUMN IF NOT EXISTS email TEXT,
    ADD COLUMN IF NOT EXISTS address TEXT,
    ADD COLUMN IF NOT EXISTS highest_qualification TEXT,
    ADD COLUMN IF NOT EXISTS institution_name TEXT,
    ADD COLUMN IF NOT EXISTS completion_year INTEGER,
    ADD COLUMN IF NOT EXISTS education_status TEXT,
    ADD COLUMN IF NOT EXISTS placement_status TEXT,
    ADD COLUMN IF NOT EXISTS placement_achieved_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS uploaded_documents TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

UPDATE beneficiaries
SET placement_achieved_at = CURRENT_TIMESTAMP
WHERE placement_achieved_at IS NULL
  AND lower(trim(coalesce(placement_status, ''))) = ANY (
    ARRAY['placed', 'successfully placed', 'successfully_placed', 'employed', 'hired']
  );

CREATE TABLE IF NOT EXISTS programs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE CHECK (length(trim(name)) > 0),
    description TEXT NOT NULL DEFAULT '',
    program_code TEXT,
    start_date DATE,
    end_date DATE,
    status TEXT NOT NULL DEFAULT 'active',
    location TEXT,
    capacity INTEGER,
    coordinator TEXT,
    eligibility_rules JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE programs
    ADD COLUMN IF NOT EXISTS program_code TEXT,
    ADD COLUMN IF NOT EXISTS start_date DATE,
    ADD COLUMN IF NOT EXISTS end_date DATE,
    ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active',
    ADD COLUMN IF NOT EXISTS location TEXT,
    ADD COLUMN IF NOT EXISTS capacity INTEGER,
    ADD COLUMN IF NOT EXISTS coordinator TEXT,
    ADD COLUMN IF NOT EXISTS eligibility_rules JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS enrollments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    beneficiary_id UUID NOT NULL REFERENCES beneficiaries(id) ON DELETE CASCADE,
    program_id UUID NOT NULL REFERENCES programs(id) ON DELETE RESTRICT,
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'completed', 'exited')),
    started_on DATE NOT NULL DEFAULT CURRENT_DATE,
    ended_on DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (beneficiary_id, program_id),
    CHECK (ended_on IS NULL OR ended_on >= started_on)
);

CREATE TABLE IF NOT EXISTS milestones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enrollment_id UUID NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (length(trim(title)) > 0),
    description TEXT NOT NULL DEFAULT '',
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS referrals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    beneficiary_id UUID NOT NULL REFERENCES beneficiaries(id) ON DELETE CASCADE,
    from_enrollment_id UUID REFERENCES enrollments(id) ON DELETE SET NULL,
    target_program_id UUID NOT NULL REFERENCES programs(id) ON DELETE RESTRICT,
    notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'accepted', 'declined')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS eligibility_reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    beneficiary_id UUID NOT NULL REFERENCES beneficiaries(id) ON DELETE CASCADE,
    program_id UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('eligible', 'not_eligible')),
    notes TEXT NOT NULL DEFAULT '',
    reviewer_name TEXT,
    reviewed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (beneficiary_id, program_id)
);

ALTER TABLE eligibility_reviews
    ADD COLUMN IF NOT EXISTS reviewer_name TEXT;

CREATE TABLE IF NOT EXISTS eligibility_assessments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    beneficiary_id UUID NOT NULL REFERENCES beneficiaries(id) ON DELETE CASCADE,
    program_id UUID NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
    eligible BOOLEAN NOT NULL,
    checks JSONB NOT NULL DEFAULT '[]'::jsonb,
    assessed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS enrollments_beneficiary_id_idx
    ON enrollments (beneficiary_id);
CREATE INDEX IF NOT EXISTS milestones_enrollment_id_idx
    ON milestones (enrollment_id);
CREATE INDEX IF NOT EXISTS referrals_beneficiary_id_idx
    ON referrals (beneficiary_id);
CREATE INDEX IF NOT EXISTS eligibility_assessments_beneficiary_program_idx
    ON eligibility_assessments (beneficiary_id, program_id, assessed_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS programs_program_code_unique_idx
    ON programs (program_code) WHERE program_code IS NOT NULL;
