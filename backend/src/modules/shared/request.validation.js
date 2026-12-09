const pool = require('../../db');

const validStatuses = {
  enrollment: ['active', 'completed', 'exited'],
  referral: ['pending', 'accepted', 'declined'],
};

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function requireText(value, field, maxLength) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw httpError(400, `${field} is required`);
  }
  if (value.trim().length > maxLength) {
    throw httpError(400, `${field} must be ${maxLength} characters or fewer`);
  }
  return value.trim();
}

function optionalText(value, field, maxLength) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string' || value.length > maxLength) {
    throw httpError(400, `${field} must be a string of ${maxLength} characters or fewer`);
  }
  return value.trim();
}

function requireUuid(value, field) {
  if (
    typeof value !== 'string'
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  ) {
    throw httpError(400, `${field} must be a valid UUID`);
  }
  return value;
}

function requireStatus(value, type) {
  if (!validStatuses[type].includes(value)) {
    throw httpError(400, `status must be one of: ${validStatuses[type].join(', ')}`);
  }
  return value;
}

async function requireRecord(table, id, label) {
  const { rows } = await pool.query(`SELECT id FROM ${table} WHERE id = $1`, [id]);
  if (rows.length === 0) throw httpError(404, `${label} not found`);
}

module.exports = {
  httpError,
  requireText,
  optionalText,
  requireUuid,
  requireStatus,
  requireRecord,
};
