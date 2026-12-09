const express = require('express');
const pool = require('../../db');
const {
  httpError,
  requireText,
  optionalText,
  requireUuid,
  requireStatus,
  requireRecord,
} = require('../shared/request.validation');
const { evaluateEligibility } = require('../eligibility/eligibility.rules');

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

router.post('/beneficiaries/:id/check-eligibility', async (req, res) => {
  const beneficiaryId = requireUuid(req.params.id, 'beneficiary id');
  const programId = requireUuid(req.body.program_id, 'program_id');
  const beneficiaryResult = await pool.query(
    `SELECT id, full_name,
            COALESCE(EXTRACT(YEAR FROM AGE(CURRENT_DATE, date_of_birth))::int, age) AS age,
            highest_qualification, education_status, placement_status, location, uploaded_documents
     FROM beneficiaries
     WHERE id = $1`,
    [beneficiaryId],
  );
  if (beneficiaryResult.rows.length === 0) throw httpError(404, 'Beneficiary not found');
  const programResult = await pool.query(
    `SELECT id, name, start_date, end_date, status, eligibility_rules
     FROM programs
     WHERE id = $1`,
    [programId],
  );
  if (programResult.rows.length === 0) throw httpError(404, 'Program not found');
  const { rows: enrollments } = await pool.query(
    'SELECT program_id, status FROM enrollments WHERE beneficiary_id = $1',
    [beneficiaryId],
  );
  const result = evaluateEligibility({
    beneficiary: beneficiaryResult.rows[0],
    program: programResult.rows[0],
    enrollments,
  });
  const { rows } = await pool.query(
    `INSERT INTO eligibility_assessments (beneficiary_id, program_id, eligible, checks)
     VALUES ($1, $2, $3, $4::jsonb)
     RETURNING id, beneficiary_id, program_id, eligible, checks, assessed_at`,
    [beneficiaryId, programId, result.eligible, JSON.stringify(result.checks)],
  );
  res.json({
    ...rows[0],
    program_name: programResult.rows[0].name,
    recommended_program: result.eligible
      ? { id: programResult.rows[0].id, name: programResult.rows[0].name }
      : null,
  });
});

const enrollBeneficiary = async (req, res) => {
  const beneficiaryId = requireUuid(req.params.id, 'beneficiary id');
  const programId = requireUuid(req.body.program_id, 'program_id');
  await requireRecord('beneficiaries', beneficiaryId, 'Beneficiary');

  const [beneficiaryResult, programResult, enrollments, eligibilityReview] = await Promise.all([
    pool.query(
      `SELECT id, full_name,
              COALESCE(EXTRACT(YEAR FROM AGE(CURRENT_DATE, date_of_birth))::int, age) AS age,
              highest_qualification, education_status, placement_status, location, uploaded_documents
       FROM beneficiaries WHERE id = $1`,
      [beneficiaryId],
    ),
    pool.query(
      `SELECT id, name, start_date, end_date, status, eligibility_rules
       FROM programs WHERE id = $1`,
      [programId],
    ),
    pool.query('SELECT program_id, status FROM enrollments WHERE beneficiary_id = $1', [beneficiaryId]),
    pool.query(
      `SELECT status FROM eligibility_reviews
       WHERE beneficiary_id = $1 AND program_id = $2`,
      [beneficiaryId, programId],
    ),
  ]);
  if (programResult.rows.length === 0) throw httpError(404, 'Program not found');
  const program = programResult.rows[0];
  const evaluation = evaluateEligibility({
    beneficiary: beneficiaryResult.rows[0],
    program,
    enrollments: enrollments.rows,
  });
  if (!evaluation.eligible) {
    const failedChecks = evaluation.checks.filter((check) => !check.passed);
    throw httpError(409, failedChecks.map((check) => check.message).join(' '));
  }
  if (eligibilityReview.rows[0]?.status !== 'eligible') {
    throw httpError(409, 'A reviewer must mark the beneficiary eligible before enrollment.');
  }

  const { rows } = await pool.query(
    `INSERT INTO enrollments (beneficiary_id, program_id)
     VALUES ($1, $2)
     ON CONFLICT (beneficiary_id, program_id) DO NOTHING
     RETURNING id, beneficiary_id, program_id, status, started_on, ended_on, created_at`,
    [beneficiaryId, programId],
  );
  if (rows.length === 0) {
    throw httpError(409, 'Beneficiary is already enrolled in this program');
  }
  res.status(201).json(rows[0]);
};

router.post('/beneficiaries/:id/enrollments', enrollBeneficiary);
router.post('/beneficiaries/:id/enroll', enrollBeneficiary);

async function updateEnrollment(req, res) {
  const id = requireUuid(req.params.id, 'enrollment id');
  const status = requireStatus(req.body.status, 'enrollment');
  const requestedEndDate = optionalDate(req.body.ended_on, 'ended_on');
  const existing = await pool.query(
    `SELECT started_on::text AS started_on,
            ended_on::text AS ended_on,
            CURRENT_DATE::text AS current_date
     FROM enrollments
     WHERE id = $1`,
    [id],
  );
  if (existing.rows.length === 0) throw httpError(404, 'Enrollment not found');
  const startedOn = String(existing.rows[0].started_on).slice(0, 10);
  const endedOn = status === 'active'
    ? null
    : requestedEndDate || (existing.rows[0].ended_on
      ? existing.rows[0].ended_on
      : existing.rows[0].current_date);
  if (endedOn && endedOn < startedOn) {
    throw httpError(400, 'ended_on cannot be before started_on');
  }
  const { rows } = await pool.query(
    `UPDATE enrollments
     SET status = $2,
         ended_on = $3
     WHERE id = $1
     RETURNING id, beneficiary_id, program_id, status, started_on, ended_on, created_at`,
    [id, status, endedOn],
  );
  if (rows.length === 0) throw httpError(404, 'Enrollment not found');
  res.json(rows[0]);
}

router.patch('/enrollments/:id', updateEnrollment);
router.put('/enrollments/:id', updateEnrollment);

router.delete('/enrollments/:id', async (req, res) => {
  const id = requireUuid(req.params.id, 'enrollment id');
  const { rowCount } = await pool.query(
    'DELETE FROM enrollments WHERE id = $1',
    [id],
  );
  if (rowCount === 0) throw httpError(404, 'Enrollment not found');
  res.status(204).send();
});

router.post('/enrollments/:id/milestones', async (req, res) => {
  const enrollmentId = requireUuid(req.params.id, 'enrollment id');
  const title = requireText(req.body.title, 'title', 200);
  const description = optionalText(req.body.description, 'description', 2000);
  const completed = req.body.completed === undefined ? false : req.body.completed;
  if (typeof completed !== 'boolean') {
    throw httpError(400, 'completed must be a boolean');
  }
  await requireRecord('enrollments', enrollmentId, 'Enrollment');

  const { rows } = await pool.query(
    `INSERT INTO milestones (enrollment_id, title, description, completed_at)
     VALUES ($1, $2, $3, CASE WHEN $4 THEN now() ELSE NULL END)
     RETURNING id, enrollment_id, title, description, completed_at, created_at`,
    [enrollmentId, title, description, completed],
  );
  res.status(201).json(rows[0]);
});

router.patch('/milestones/:id', async (req, res) => {
  const id = requireUuid(req.params.id, 'milestone id');
  const title = req.body.title === undefined
    ? undefined
    : requireText(req.body.title, 'title', 200);
  const description = req.body.description === undefined
    ? undefined
    : optionalText(req.body.description, 'description', 2000);
  const completed = req.body.completed === undefined
    ? undefined
    : req.body.completed;
  if (completed !== undefined && typeof completed !== 'boolean') {
    throw httpError(400, 'completed must be a boolean');
  }
  if (title === undefined && description === undefined && completed === undefined) {
    throw httpError(400, 'At least one of title, description, or completed is required');
  }

  const { rows } = await pool.query(
    `UPDATE milestones
     SET title = COALESCE($2, title),
         description = COALESCE($3, description),
         completed_at = CASE
           WHEN $4 IS NULL THEN completed_at
           WHEN $4 THEN COALESCE(completed_at, now())
           ELSE NULL
         END
     WHERE id = $1
     RETURNING id, enrollment_id, title, description, completed_at, created_at`,
    [id, title, description, completed],
  );
  if (rows.length === 0) throw httpError(404, 'Milestone not found');
  res.json(rows[0]);
});

router.put('/milestones/:id', async (req, res) => {
  const id = requireUuid(req.params.id, 'milestone id');
  const title = requireText(req.body.title, 'title', 200);
  const description = optionalText(req.body.description, 'description', 2000);
  const completed = req.body.completed === undefined ? false : req.body.completed;
  if (typeof completed !== 'boolean') {
    throw httpError(400, 'completed must be a boolean');
  }
  const { rows } = await pool.query(
    `UPDATE milestones
     SET title = $2,
         description = $3,
         completed_at = CASE WHEN $4 THEN COALESCE(completed_at, now()) ELSE NULL END
     WHERE id = $1
     RETURNING id, enrollment_id, title, description, completed_at, created_at`,
    [id, title, description, completed],
  );
  if (rows.length === 0) throw httpError(404, 'Milestone not found');
  res.json(rows[0]);
});

router.delete('/milestones/:id', async (req, res) => {
  const id = requireUuid(req.params.id, 'milestone id');
  const { rowCount } = await pool.query(
    'DELETE FROM milestones WHERE id = $1',
    [id],
  );
  if (rowCount === 0) throw httpError(404, 'Milestone not found');
  res.status(204).send();
});

router.post('/beneficiaries/:id/referrals', async (req, res) => {
  const beneficiaryId = requireUuid(req.params.id, 'beneficiary id');
  const targetProgramId = requireUuid(req.body.target_program_id, 'target_program_id');
  const fromEnrollmentId = req.body.from_enrollment_id === undefined
    ? null
    : requireUuid(req.body.from_enrollment_id, 'from_enrollment_id');
  const notes = optionalText(req.body.notes, 'notes', 2000);

  await requireRecord('beneficiaries', beneficiaryId, 'Beneficiary');
  await requireRecord('programs', targetProgramId, 'Target program');
  if (fromEnrollmentId) {
    const { rows } = await pool.query(
      'SELECT id FROM enrollments WHERE id = $1 AND beneficiary_id = $2',
      [fromEnrollmentId, beneficiaryId],
    );
    if (rows.length === 0) {
      throw httpError(400, 'from_enrollment_id must belong to this beneficiary');
    }
  }

  const { rows } = await pool.query(
    `INSERT INTO referrals (beneficiary_id, from_enrollment_id, target_program_id, notes)
     VALUES ($1, $2, $3, $4)
     RETURNING id, beneficiary_id, from_enrollment_id, target_program_id, notes, status, created_at`,
    [beneficiaryId, fromEnrollmentId, targetProgramId, notes],
  );
  res.status(201).json(rows[0]);
});

router.patch('/referrals/:id', async (req, res) => {
  const id = requireUuid(req.params.id, 'referral id');
  const status = requireStatus(req.body.status, 'referral');
  const { rows } = await pool.query(
    `UPDATE referrals
     SET status = $2
     WHERE id = $1
     RETURNING id, beneficiary_id, from_enrollment_id, target_program_id, notes, status, created_at`,
    [id, status],
  );
  if (rows.length === 0) throw httpError(404, 'Referral not found');
  res.json(rows[0]);
});

router.put('/referrals/:id', async (req, res) => {
  const id = requireUuid(req.params.id, 'referral id');
  const status = requireStatus(req.body.status, 'referral');
  const notes = optionalText(req.body.notes, 'notes', 2000);
  const { rows } = await pool.query(
    `UPDATE referrals
     SET status = $2,
         notes = $3
     WHERE id = $1
     RETURNING id, beneficiary_id, from_enrollment_id, target_program_id, notes, status, created_at`,
    [id, status, notes],
  );
  if (rows.length === 0) throw httpError(404, 'Referral not found');
  res.json(rows[0]);
});

router.patch('/referrals/:id/notes', async (req, res) => {
  const id = requireUuid(req.params.id, 'referral id');
  const notes = optionalText(req.body.notes, 'notes', 2000);
  const { rows } = await pool.query(
    `UPDATE referrals
     SET notes = $2
     WHERE id = $1
     RETURNING id, beneficiary_id, from_enrollment_id, target_program_id, notes, status, created_at`,
    [id, notes],
  );
  if (rows.length === 0) throw httpError(404, 'Referral not found');
  res.json(rows[0]);
});

router.delete('/referrals/:id', async (req, res) => {
  const id = requireUuid(req.params.id, 'referral id');
  const { rowCount } = await pool.query(
    'DELETE FROM referrals WHERE id = $1',
    [id],
  );
  if (rowCount === 0) throw httpError(404, 'Referral not found');
  res.status(204).send();
});

module.exports = router;
