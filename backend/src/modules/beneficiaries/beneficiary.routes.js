const express = require('express');
const pool = require('../../db');
const {
  httpError,
  requireText,
  optionalText,
  requireUuid,
  requireRecord,
} = require('../shared/request.validation');

const router = express.Router();

function optionalDate(value, field) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw httpError(400, `${field} must be a date in YYYY-MM-DD format`);
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw httpError(400, `${field} must be a valid date`);
  }
  return value;
}

function optionalYear(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const year = Number(value);
  if (!Number.isInteger(year) || year < 1900 || year > new Date().getFullYear()) {
    throw httpError(400, `completion_year must be an integer between 1900 and ${new Date().getFullYear()}`);
  }
  return year;
}

function readBeneficiaryFields(body) {
  const values = {};
  for (const [field, maxLength] of [
    ['phone_number', 40],
    ['email', 254],
    ['address', 500],
    ['location', 200],
    ['highest_qualification', 150],
    ['institution_name', 200],
    ['education_status', 100],
    ['placement_status', 100],
    ['gender', 100],
  ]) {
    if (body[field] !== undefined) values[field] = optionalText(body[field], field, maxLength) || null;
  }
  if (body.uploaded_documents !== undefined) {
    if (!Array.isArray(body.uploaded_documents) || body.uploaded_documents.length > 50) {
      throw httpError(400, 'uploaded_documents must be an array of 50 items or fewer');
    }
    values.uploaded_documents = body.uploaded_documents
      .map((document) => optionalText(document, 'uploaded_documents', 120))
      .filter(Boolean);
  }
  if (body.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) {
    throw httpError(400, 'email must be a valid email address');
  }
  const dateOfBirth = optionalDate(body.date_of_birth, 'date_of_birth');
  if (dateOfBirth !== undefined) {
    if (dateOfBirth && dateOfBirth > new Date().toISOString().slice(0, 10)) {
      throw httpError(400, 'date_of_birth cannot be in the future');
    }
    values.date_of_birth = dateOfBirth;
  }
  const completionYear = optionalYear(body.completion_year);
  if (completionYear !== undefined) values.completion_year = completionYear;
  if (body.age !== undefined) {
    if (body.age === null || body.age === '') values.age = null;
    else {
      const age = Number(body.age);
      if (!Number.isInteger(age) || age < 0 || age > 150) {
        throw httpError(400, 'age must be an integer between 0 and 150');
      }
      values.age = age;
    }
  }
  return values;
}

const journeyQuery = `
  WITH enrollment_journey AS (
    SELECT e.*,
           EXISTS (
             SELECT 1
             FROM enrollments previous
             WHERE previous.beneficiary_id = e.beneficiary_id
               AND previous.program_id <> e.program_id
               AND (previous.started_on, previous.created_at, previous.id)
                 < (e.started_on, e.created_at, e.id)
           ) AS progressed
    FROM enrollments e
    WHERE e.beneficiary_id = $1
  )
  SELECT
    'beneficiary_registered' AS type,
    b.id AS reference_id,
    NULL::uuid AS program_id,
    NULL::text AS program_name,
    'Beneficiary registered' AS title,
    ''::text AS description,
    NULL::text AS status,
    b.created_at AS occurred_at
  FROM beneficiaries b
  WHERE b.id = $1

  UNION ALL

  SELECT
    CASE WHEN e.progressed THEN 'program_progressed' ELSE 'enrollment_started' END AS type,
    e.id AS reference_id,
    p.id AS program_id,
    p.name AS program_name,
    CASE WHEN e.progressed THEN 'Progressed to ' || p.name ELSE 'Enrolled in ' || p.name END AS title,
    ''::text AS description,
    e.status AS status,
    e.created_at AS occurred_at
  FROM enrollment_journey e
  JOIN programs p ON p.id = e.program_id

  UNION ALL

  SELECT
    'program_completed' AS type,
    e.id AS reference_id,
    p.id AS program_id,
    p.name AS program_name,
    'Completed ' || p.name AS title,
    ''::text AS description,
    'completed'::text AS status,
    COALESCE(e.ended_on::timestamptz, e.created_at) AS occurred_at
  FROM enrollments e
  JOIN programs p ON p.id = e.program_id
  WHERE e.beneficiary_id = $1 AND e.status = 'completed'

  UNION ALL

  SELECT
    'placement_achieved' AS type,
    b.id AS reference_id,
    NULL::uuid AS program_id,
    NULL::text AS program_name,
    'Successfully placed' AS title,
    ''::text AS description,
    'successfully_placed'::text AS status,
    b.placement_achieved_at AS occurred_at
  FROM beneficiaries b
  WHERE b.id = $1 AND b.placement_achieved_at IS NOT NULL

  UNION ALL

  SELECT
    CASE WHEN m.completed_at IS NOT NULL
      THEN 'milestone_completed'
      ELSE 'milestone_added'
    END AS type,
    m.id AS reference_id,
    p.id AS program_id,
    p.name AS program_name,
    m.title AS title,
    m.description AS description,
    CASE WHEN m.completed_at IS NOT NULL THEN 'completed' ELSE 'pending' END AS status,
    COALESCE(m.completed_at, m.created_at) AS occurred_at
  FROM milestones m
  JOIN enrollments e ON e.id = m.enrollment_id
  JOIN programs p ON p.id = e.program_id
  WHERE e.beneficiary_id = $1

  UNION ALL

  SELECT
    'referral_created' AS type,
    r.id AS reference_id,
    p.id AS program_id,
    p.name AS program_name,
    'Referred to ' || p.name AS title,
    r.notes AS description,
    r.status AS status,
    r.created_at AS occurred_at
  FROM referrals r
  JOIN programs p ON p.id = r.target_program_id
  WHERE r.beneficiary_id = $1

  UNION ALL

  SELECT
    'eligibility_reviewed' AS type,
    er.id AS reference_id,
    p.id AS program_id,
    p.name AS program_name,
    CASE WHEN er.status = 'eligible'
      THEN 'Marked eligible for ' || p.name
      ELSE 'Marked not eligible for ' || p.name
    END AS title,
    er.notes AS description,
    er.status AS status,
    er.reviewed_at AS occurred_at
  FROM eligibility_reviews er
  JOIN programs p ON p.id = er.program_id
  WHERE er.beneficiary_id = $1

  UNION ALL

  SELECT
    'eligibility_assessed' AS type,
    ea.id AS reference_id,
    p.id AS program_id,
    p.name AS program_name,
    CASE WHEN ea.eligible
      THEN 'Eligible for ' || p.name
      ELSE 'Not eligible for ' || p.name
    END AS title,
    COALESCE(
      (SELECT string_agg(check_item->>'message', ' ')
       FROM jsonb_array_elements(ea.checks) AS checks(check_item)
       WHERE check_item->>'passed' = 'false'),
      ''
    ) AS description,
    CASE WHEN ea.eligible THEN 'eligible' ELSE 'not_eligible' END AS status,
    ea.assessed_at AS occurred_at
  FROM eligibility_assessments ea
  JOIN programs p ON p.id = ea.program_id
  WHERE ea.beneficiary_id = $1

  ORDER BY occurred_at ASC`;

router.get('/', async (req, res) => {
  const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const { rows } = await pool.query(
    `SELECT b.id, b.full_name, b.age, b.gender, b.location, b.created_at,
            b.date_of_birth, b.phone_number, b.email, b.address,
            b.highest_qualification, b.institution_name, b.completion_year,
            b.education_status, b.placement_status, b.uploaded_documents,
            count(e.id)::int AS enrollment_count,
            COALESCE(
              string_agg(DISTINCT p.name, ', ') FILTER (WHERE e.status = 'active'),
              ''
            ) AS current_program,
            CASE
              WHEN bool_or(e.status = 'active') THEN 'active'
              WHEN bool_or(e.status = 'completed') THEN 'completed'
              WHEN count(e.id) > 0 THEN 'exited'
              ELSE 'registered'
            END AS journey_status
     FROM beneficiaries b
     LEFT JOIN enrollments e ON e.beneficiary_id = b.id
     LEFT JOIN programs p ON p.id = e.program_id
     WHERE ($1 = '' OR b.full_name ILIKE '%' || $1 || '%')
     GROUP BY b.id
     ORDER BY b.created_at DESC`,
    [search],
  );
  res.json(rows);
});

router.post('/', async (req, res) => {
  const fullName = requireText(req.body.full_name, 'full_name', 200);
  const fields = readBeneficiaryFields(req.body);
  if (!fields.date_of_birth) throw httpError(400, 'date_of_birth is required');
  if (!fields.phone_number) throw httpError(400, 'phone_number is required');
  if (!fields.location) throw httpError(400, 'location is required');
  const initialProgramId = req.body.initial_program_id
    ? requireUuid(req.body.initial_program_id, 'initial_program_id')
    : null;
  const initialEnrollmentDate = optionalDate(req.body.initial_enrollment_date, 'initial_enrollment_date');
  if (initialEnrollmentDate && initialEnrollmentDate > new Date().toISOString().slice(0, 10)) {
    throw httpError(400, 'initial_enrollment_date cannot be in the future');
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO beneficiaries (
         full_name, age, gender, location, date_of_birth, phone_number, email,
         address, highest_qualification, institution_name, completion_year,
         education_status, placement_status, placement_achieved_at, uploaded_documents
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
         CASE WHEN lower(trim(coalesce($13, ''))) = ANY (
           ARRAY['placed', 'successfully placed', 'successfully_placed', 'employed', 'hired']
         ) THEN now() END,
         $14
       )
       RETURNING id, full_name, age, gender, location, date_of_birth, phone_number,
                 email, address, highest_qualification, institution_name,
                 completion_year, education_status, placement_status, uploaded_documents, created_at`,
      [
        fullName,
        fields.age ?? null,
        fields.gender ?? null,
        fields.location ?? null,
        fields.date_of_birth ?? null,
        fields.phone_number ?? null,
        fields.email ?? null,
        fields.address ?? null,
        fields.highest_qualification ?? null,
        fields.institution_name ?? null,
        fields.completion_year ?? null,
        fields.education_status ?? null,
        fields.placement_status ?? null,
        fields.uploaded_documents ?? [],
      ],
    );
    let initialEnrollment = null;
    if (initialProgramId) {
      const program = await client.query(
        'SELECT id FROM programs WHERE id = $1 AND status = $2',
        [initialProgramId, 'active'],
      );
      if (program.rows.length === 0) throw httpError(404, 'Active initial program not found');
      const enrollment = await client.query(
        `INSERT INTO enrollments (beneficiary_id, program_id, started_on)
         VALUES ($1, $2, COALESCE($3::date, CURRENT_DATE))
         RETURNING id, beneficiary_id, program_id, status, started_on, ended_on, created_at`,
        [rows[0].id, initialProgramId, initialEnrollmentDate ?? null],
      );
      initialEnrollment = enrollment.rows[0];
    }
    await client.query('COMMIT');
    res.status(201).json({ ...rows[0], initial_enrollment: initialEnrollment });
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

router.put('/:id', async (req, res) => {
  const id = requireUuid(req.params.id, 'beneficiary id');
  const fullName = requireText(req.body.full_name, 'full_name', 200);
  const fields = readBeneficiaryFields(req.body);
  const { rows } = await pool.query(
    `UPDATE beneficiaries
     SET full_name = $2,
         age = CASE
           WHEN $3 THEN $4
           WHEN $9 THEN EXTRACT(YEAR FROM AGE(CURRENT_DATE, $10::date))::int
           ELSE age
         END,
         gender = CASE WHEN $5 THEN $6 ELSE gender END,
         location = CASE WHEN $7 THEN $8 ELSE location END,
         date_of_birth = CASE WHEN $9 THEN $10::date ELSE date_of_birth END,
         phone_number = CASE WHEN $11 THEN $12 ELSE phone_number END,
         email = CASE WHEN $13 THEN $14 ELSE email END,
         address = CASE WHEN $15 THEN $16 ELSE address END,
         highest_qualification = CASE WHEN $17 THEN $18 ELSE highest_qualification END,
         institution_name = CASE WHEN $19 THEN $20 ELSE institution_name END,
         completion_year = CASE WHEN $21 THEN $22 ELSE completion_year END,
         education_status = CASE WHEN $23 THEN $24 ELSE education_status END,
         placement_status = CASE WHEN $25 THEN $26 ELSE placement_status END,
         placement_achieved_at = CASE
           WHEN $25 AND lower(trim(coalesce($26, ''))) = ANY (
             ARRAY['placed', 'successfully placed', 'successfully_placed', 'employed', 'hired']
           ) THEN COALESCE(placement_achieved_at, now())
           ELSE placement_achieved_at
         END,
         uploaded_documents = CASE WHEN $27 THEN $28::text[] ELSE uploaded_documents END
     WHERE id = $1
     RETURNING id, full_name, age, gender, location, date_of_birth, phone_number,
               email, address, highest_qualification, institution_name,
               completion_year, education_status, placement_status, uploaded_documents, created_at`,
    [
      id,
      fullName,
      fields.age !== undefined,
      fields.age,
      fields.gender !== undefined,
      fields.gender,
      fields.location !== undefined,
      fields.location,
      fields.date_of_birth !== undefined,
      fields.date_of_birth,
      fields.phone_number !== undefined,
      fields.phone_number,
      fields.email !== undefined,
      fields.email,
      fields.address !== undefined,
      fields.address,
      fields.highest_qualification !== undefined,
      fields.highest_qualification,
      fields.institution_name !== undefined,
      fields.institution_name,
      fields.completion_year !== undefined,
      fields.completion_year,
      fields.education_status !== undefined,
      fields.education_status,
      fields.placement_status !== undefined,
      fields.placement_status,
      fields.uploaded_documents !== undefined,
      fields.uploaded_documents,
    ],
  );
  if (rows.length === 0) throw httpError(404, 'Beneficiary not found');
  res.json(rows[0]);
});

router.put('/:id/eligibility', async (req, res) => {
  const beneficiaryId = requireUuid(req.params.id, 'beneficiary id');
  const programId = requireUuid(req.body.program_id, 'program_id');
  if (!['eligible', 'not_eligible'].includes(req.body.status)) {
    throw httpError(400, 'status must be eligible or not_eligible');
  }
  const notes = optionalText(req.body.notes, 'notes', 2000);
  const reviewerName = optionalText(req.body.reviewer_name, 'reviewer_name', 200) || null;
  await requireRecord('beneficiaries', beneficiaryId, 'Beneficiary');
  await requireRecord('programs', programId, 'Program');

  const { rows } = await pool.query(
    `INSERT INTO eligibility_reviews (beneficiary_id, program_id, status, notes, reviewer_name)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (beneficiary_id, program_id)
     DO UPDATE SET status = EXCLUDED.status,
                   notes = EXCLUDED.notes,
                   reviewer_name = EXCLUDED.reviewer_name,
                   reviewed_at = now()
     RETURNING id, beneficiary_id, program_id, status, notes, reviewer_name, reviewed_at`,
    [beneficiaryId, programId, req.body.status, notes, reviewerName],
  );
  res.json(rows[0]);
});

router.delete('/:id', async (req, res) => {
  const id = requireUuid(req.params.id, 'beneficiary id');
  const { rowCount } = await pool.query(
    'DELETE FROM beneficiaries WHERE id = $1',
    [id],
  );
  if (rowCount === 0) throw httpError(404, 'Beneficiary not found');
  res.status(204).send();
});

router.get('/:id/journey', async (req, res) => {
  const id = requireUuid(req.params.id, 'beneficiary id');
  const beneficiaryResult = await pool.query(
    `SELECT id, full_name, created_at, age, date_of_birth, phone_number, email,
            location, address, highest_qualification, institution_name,
            completion_year, education_status, placement_status, uploaded_documents
     FROM beneficiaries WHERE id = $1`,
    [id],
  );
  if (beneficiaryResult.rows.length === 0) throw httpError(404, 'Beneficiary not found');

  const { rows } = await pool.query(journeyQuery, [id]);
  res.json({
    ...beneficiaryResult.rows[0],
    journey: rows,
  });
});

router.get('/:id', async (req, res) => {
  const id = requireUuid(req.params.id, 'beneficiary id');
  const beneficiaryResult = await pool.query(
    `SELECT id, full_name, age, gender, location, date_of_birth, phone_number,
            email, address, highest_qualification, institution_name,
            completion_year, education_status, placement_status, uploaded_documents, created_at
     FROM beneficiaries WHERE id = $1`,
    [id],
  );
  if (beneficiaryResult.rows.length === 0) throw httpError(404, 'Beneficiary not found');

  const [enrollments, referrals, journey, eligibilityReviews, eligibilityAssessments] = await Promise.all([
    pool.query(
      `SELECT e.id, e.status, e.started_on, e.ended_on, e.created_at,
              p.id AS program_id, p.name AS program_name,
              COALESCE(
                json_agg(
                  json_build_object(
                    'id', m.id,
                    'title', m.title,
                    'description', m.description,
                    'completed_at', m.completed_at
                  ) ORDER BY m.created_at
                ) FILTER (WHERE m.id IS NOT NULL),
                '[]'
              ) AS milestones
       FROM enrollments e
       JOIN programs p ON p.id = e.program_id
       LEFT JOIN milestones m ON m.enrollment_id = e.id
       WHERE e.beneficiary_id = $1
       GROUP BY e.id, p.id
       ORDER BY e.started_on DESC`,
      [id],
    ),
    pool.query(
      `SELECT r.id, r.status, r.notes, r.created_at,
              r.target_program_id, p.name AS target_program_name,
              r.from_enrollment_id
       FROM referrals r
       JOIN programs p ON p.id = r.target_program_id
       WHERE r.beneficiary_id = $1
       ORDER BY r.created_at DESC`,
      [id],
    ),
    pool.query(journeyQuery, [id]),
    pool.query(
      `SELECT er.id, er.program_id, p.name AS program_name,
              er.status, er.notes, er.reviewer_name, er.reviewed_at
       FROM eligibility_reviews er
       JOIN programs p ON p.id = er.program_id
       WHERE er.beneficiary_id = $1
       ORDER BY er.reviewed_at DESC`,
      [id],
    ),
    pool.query(
      `SELECT ea.id, ea.program_id, p.name AS program_name,
              ea.eligible, ea.checks, ea.assessed_at
       FROM eligibility_assessments ea
       JOIN programs p ON p.id = ea.program_id
       WHERE ea.beneficiary_id = $1
       ORDER BY ea.assessed_at DESC`,
      [id],
    ),
  ]);

  res.json({
    ...beneficiaryResult.rows[0],
    enrollments: enrollments.rows,
    referrals: referrals.rows,
    journey: journey.rows,
    eligibility_reviews: eligibilityReviews.rows,
    eligibility_assessments: eligibilityAssessments.rows,
  });
});

module.exports = router;
