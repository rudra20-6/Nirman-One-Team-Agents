const pool = require('../../db');

async function completeExpiredEnrollments(programId = null) {
  const { rowCount } = await pool.query(
    `UPDATE enrollments e
     SET status = 'completed',
         ended_on = GREATEST(e.started_on, p.end_date)
     FROM programs p
     WHERE p.id = e.program_id
       AND p.end_date < CURRENT_DATE
       AND e.status = 'active'
       AND ($1::uuid IS NULL OR e.program_id = $1)`,
    [programId],
  );
  return rowCount;
}

module.exports = completeExpiredEnrollments;
