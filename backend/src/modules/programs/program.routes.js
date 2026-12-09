const express = require('express');
const pool = require('../../db');
const {
  httpError,
  requireText,
  optionalText,
  requireUuid,
  requireRecord,
} = require('../shared/request.validation');
const { validateEligibilityRules } = require('../eligibility/eligibility.rules');
const completeExpiredEnrollments = require('../lifecycle/enrollment-expiry');

const router = express.Router();

const programStatuses = ['active', 'inactive', 'closed'];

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

function optionalCapacity(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  const capacity = Number(value);
  if (!Number.isInteger(capacity) || capacity < 0) {
    throw httpError(400, 'capacity must be a non-negative integer');
  }
  return capacity;
}

function readProgramFields(body) {
  const values = {};
  for (const [field, maxLength] of [
    ['program_code', 100],
    ['location', 200],
    ['coordinator', 200],
  ]) {
    if (body[field] !== undefined) values[field] = optionalText(body[field], field, maxLength) || null;
  }
  for (const field of ['start_date', 'end_date']) {
    const value = optionalDate(body[field], field);
    if (value !== undefined) values[field] = value;
  }
  const capacity = optionalCapacity(body.capacity);
  if (capacity !== undefined) values.capacity = capacity;
  if (body.status !== undefined) {
    if (!programStatuses.includes(body.status)) {
      throw httpError(400, `status must be one of: ${programStatuses.join(', ')}`);
    }
    values.status = body.status;
  }
  if (body.eligibility_rules !== undefined) {
    values.eligibility_rules = validateEligibilityRules(body.eligibility_rules);
  }
  if (values.start_date && values.end_date && values.end_date < values.start_date) {
    throw httpError(400, 'end_date cannot be before start_date');
  }
  return values;
}

async function validateProgramChanges(id, fields) {
  const { rows } = await pool.query(
    'SELECT id, start_date, end_date FROM programs WHERE id = $1',
    [id],
  );
  if (rows.length === 0) throw httpError(404, 'Program not found');
  const startDate = fields.start_date === undefined ? rows[0].start_date : fields.start_date;
  const endDate = fields.end_date === undefined ? rows[0].end_date : fields.end_date;
  if (startDate && endDate && String(endDate).slice(0, 10) < String(startDate).slice(0, 10)) {
    throw httpError(400, 'end_date cannot be before start_date');
  }
  const previousProgramId = fields.eligibility_rules?.previous_program_id;
  if (previousProgramId) {
    if (previousProgramId.toLowerCase() === id.toLowerCase()) {
      throw httpError(400, 'A program cannot require itself as a previous program');
    }
    await requireRecord('programs', previousProgramId, 'Previous program');
  }
}

router.get('/', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT p.id, p.name, p.description, p.program_code,
            p.start_date, p.end_date, p.status, p.location, p.capacity,
            p.coordinator, p.eligibility_rules, p.created_at,
            count(e.id)::int AS beneficiary_count
     FROM programs p
     LEFT JOIN enrollments e ON e.program_id = p.id
     GROUP BY p.id
     ORDER BY p.name`,
  );
  res.json(rows);
});

router.post('/', async (req, res) => {
  const name = requireText(req.body.name, 'name', 200);
  const description = optionalText(req.body.description, 'description', 2000);
  const fields = readProgramFields(req.body);
  if (!fields.program_code) throw httpError(400, 'program_code is required');
  if (!fields.start_date) throw httpError(400, 'start_date is required');
  if (!fields.status) throw httpError(400, 'status is required');
  if (fields.eligibility_rules?.previous_program_id) {
    await requireRecord('programs', fields.eligibility_rules.previous_program_id, 'Previous program');
  }
  const { rows } = await pool.query(
    `INSERT INTO programs (
       name, description, program_code, start_date, end_date, status,
       location, capacity, coordinator, eligibility_rules
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id, name, description, program_code, start_date, end_date,
               status, location, capacity, coordinator, eligibility_rules, created_at`,
    [
      name,
      description,
      fields.program_code || null,
      fields.start_date || null,
      fields.end_date || null,
      fields.status || 'active',
      fields.location || null,
      fields.capacity === undefined ? null : fields.capacity,
      fields.coordinator || null,
      JSON.stringify(fields.eligibility_rules || {}),
    ],
  );
  res.status(201).json(rows[0]);
});

router.get('/:id/beneficiaries', async (req, res) => {
  const id = requireUuid(req.params.id, 'program id');
  await requireRecord('programs', id, 'Program');
  const { rows } = await pool.query(
    `SELECT b.id, b.full_name, b.created_at, e.status, e.started_on,
            count(m.id)::int AS milestones,
            count(m.id) FILTER (WHERE m.completed_at IS NOT NULL)::int AS completed_milestones
     FROM enrollments e
     JOIN beneficiaries b ON b.id = e.beneficiary_id
     LEFT JOIN milestones m ON m.enrollment_id = e.id
     WHERE e.program_id = $1
     GROUP BY b.id, e.id
     ORDER BY e.started_on DESC`,
    [id],
  );
  res.json(rows);
});

router.get('/:id', async (req, res) => {
  const id = requireUuid(req.params.id, 'program id');
  const { rows } = await pool.query(
    `SELECT id, name, description, program_code, start_date, end_date,
            status, location, capacity, coordinator, eligibility_rules, created_at
     FROM programs WHERE id = $1`,
    [id],
  );
  if (rows.length === 0) throw httpError(404, 'Program not found');
  res.json(rows[0]);
});

router.put('/:id', async (req, res) => {
  const id = requireUuid(req.params.id, 'program id');
  const name = requireText(req.body.name, 'name', 200);
  const description = optionalText(req.body.description, 'description', 2000);
  const fields = readProgramFields(req.body);
  await validateProgramChanges(id, fields);
  const { rows } = await pool.query(
    `UPDATE programs
     SET name = $2,
         description = $3,
         program_code = CASE WHEN $4 THEN $5 ELSE program_code END,
         start_date = CASE WHEN $6 THEN $7::date ELSE start_date END,
         end_date = CASE WHEN $8 THEN $9::date ELSE end_date END,
         status = COALESCE($10, status),
         location = CASE WHEN $11 THEN $12 ELSE location END,
         capacity = CASE WHEN $13 THEN $14 ELSE capacity END,
         coordinator = CASE WHEN $15 THEN $16 ELSE coordinator END,
         eligibility_rules = CASE WHEN $17 THEN $18::jsonb ELSE eligibility_rules END
     WHERE id = $1
     RETURNING id, name, description, program_code, start_date, end_date,
               status, location, capacity, coordinator, eligibility_rules, created_at`,
    [
      id,
      name,
      description,
      fields.program_code !== undefined,
      fields.program_code,
      fields.start_date !== undefined,
      fields.start_date,
      fields.end_date !== undefined,
      fields.end_date,
      fields.status,
      fields.location !== undefined,
      fields.location,
      fields.capacity !== undefined,
      fields.capacity,
      fields.coordinator !== undefined,
      fields.coordinator,
      fields.eligibility_rules !== undefined,
      fields.eligibility_rules === undefined ? null : JSON.stringify(fields.eligibility_rules),
    ],
  );
  if (rows.length === 0) throw httpError(404, 'Program not found');
  await completeExpiredEnrollments(id);
  res.json(rows[0]);
});

router.patch('/:id', async (req, res) => {
  const id = requireUuid(req.params.id, 'program id');
  const name = req.body.name === undefined
    ? undefined
    : requireText(req.body.name, 'name', 200);
  const description = req.body.description === undefined
    ? undefined
    : optionalText(req.body.description, 'description', 2000);
  const fields = readProgramFields(req.body);
  if (name === undefined && description === undefined && Object.keys(fields).length === 0) {
    throw httpError(400, 'At least one program field is required');
  }
  await validateProgramChanges(id, fields);
  const { rows } = await pool.query(
    `UPDATE programs
     SET name = COALESCE($2, name),
         description = COALESCE($3, description),
         program_code = CASE WHEN $4 THEN $5 ELSE program_code END,
         start_date = CASE WHEN $6 THEN $7::date ELSE start_date END,
         end_date = CASE WHEN $8 THEN $9::date ELSE end_date END,
         status = COALESCE($10, status),
         location = CASE WHEN $11 THEN $12 ELSE location END,
         capacity = CASE WHEN $13 THEN $14 ELSE capacity END,
         coordinator = CASE WHEN $15 THEN $16 ELSE coordinator END,
         eligibility_rules = CASE WHEN $17 THEN $18::jsonb ELSE eligibility_rules END
     WHERE id = $1
     RETURNING id, name, description, program_code, start_date, end_date,
               status, location, capacity, coordinator, eligibility_rules, created_at`,
    [
      id,
      name,
      description,
      fields.program_code !== undefined,
      fields.program_code,
      fields.start_date !== undefined,
      fields.start_date,
      fields.end_date !== undefined,
      fields.end_date,
      fields.status,
      fields.location !== undefined,
      fields.location,
      fields.capacity !== undefined,
      fields.capacity,
      fields.coordinator !== undefined,
      fields.coordinator,
      fields.eligibility_rules !== undefined,
      fields.eligibility_rules === undefined ? null : JSON.stringify(fields.eligibility_rules),
    ],
  );
  if (rows.length === 0) throw httpError(404, 'Program not found');
  await completeExpiredEnrollments(id);
  res.json(rows[0]);
});

router.delete('/:id', async (req, res) => {
  const id = requireUuid(req.params.id, 'program id');
  try {
    const { rowCount } = await pool.query(
      'DELETE FROM programs WHERE id = $1',
      [id],
    );
    if (rowCount === 0) throw httpError(404, 'Program not found');
  } catch (error) {
    if (error.code === '23503') {
      throw httpError(409, 'Program cannot be deleted because it is referenced by an enrollment or referral');
    }
    throw error;
  }
  res.status(204).send();
});

module.exports = router;
