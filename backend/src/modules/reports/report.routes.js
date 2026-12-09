const express = require('express');
const pool = require('../../db');

const router = express.Router();

router.get('/summary', async (req, res) => {
  const { rows } = await pool.query(`
    WITH journey_enrollments AS (
      SELECT e.beneficiary_id, e.program_id, e.status,
             row_number() OVER (
               PARTITION BY e.beneficiary_id
               ORDER BY e.started_on, e.created_at, e.id
             ) AS journey_step
      FROM enrollments e
    ),
    latest_assessments AS (
      SELECT DISTINCT ON (beneficiary_id, program_id)
             beneficiary_id, program_id, id, eligible, assessed_at
      FROM eligibility_assessments
      ORDER BY beneficiary_id, program_id, assessed_at DESC, id DESC
    ),
    latest_reviews AS (
      SELECT DISTINCT ON (beneficiary_id, program_id)
             beneficiary_id, program_id, status, reviewed_at
      FROM eligibility_reviews
      ORDER BY beneficiary_id, program_id, reviewed_at DESC, id DESC
    ),
    eligible_pairs AS (
      SELECT la.beneficiary_id, la.program_id
      FROM latest_assessments la
      LEFT JOIN latest_reviews er
        ON er.beneficiary_id = la.beneficiary_id AND er.program_id = la.program_id
      WHERE CASE
        WHEN er.reviewed_at IS NOT NULL AND er.reviewed_at >= la.assessed_at
          THEN er.status = 'eligible'
        ELSE la.eligible
      END
      UNION
      SELECT er.beneficiary_id, er.program_id
      FROM latest_reviews er
      LEFT JOIN latest_assessments la
        ON la.beneficiary_id = er.beneficiary_id AND la.program_id = er.program_id
      WHERE la.id IS NULL AND er.status = 'eligible'
    ),
    eligible_open_programs AS (
      SELECT ep.beneficiary_id, ep.program_id, p.name
      FROM eligible_pairs ep
      JOIN programs p
        ON p.id = ep.program_id
       AND p.status = 'active'
       AND (p.start_date IS NULL OR p.start_date <= CURRENT_DATE)
       AND (p.end_date IS NULL OR p.end_date >= CURRENT_DATE)
      WHERE NOT EXISTS (
        SELECT 1
        FROM enrollments e
        WHERE e.beneficiary_id = ep.beneficiary_id
          AND e.program_id = ep.program_id
      )
    )
    SELECT
      (SELECT count(*)::int FROM programs WHERE status = 'active') AS active_programs,
      (SELECT count(DISTINCT beneficiary_id)::int
       FROM enrollments WHERE status = 'active') AS currently_enrolled,
      (SELECT count(*)::int
       FROM enrollments WHERE status = 'active') AS active_enrollments,
      (SELECT count(*)::int
       FROM enrollments WHERE status = 'completed') AS completed_programs,
      (SELECT count(*)::int
       FROM enrollments WHERE status = 'exited') AS exited_enrollments,
      (SELECT count(*)::int
       FROM enrollments) AS total_enrollments,
      (SELECT count(DISTINCT ep.beneficiary_id)::int
       FROM eligible_pairs ep
       JOIN programs p ON p.id = ep.program_id AND p.status = 'active'
       WHERE NOT EXISTS (
         SELECT 1 FROM enrollments e
         WHERE e.beneficiary_id = ep.beneficiary_id AND e.program_id = ep.program_id
       )) AS eligible_for_next_program,
      (SELECT count(DISTINCT beneficiary_id)::int
       FROM eligible_open_programs
       WHERE name ILIKE '%skill%development%') AS eligible_for_skill_development,
      (SELECT count(DISTINCT beneficiary_id)::int
       FROM eligible_open_programs
       WHERE name ILIKE '%impact%hiring%') AS ready_for_impact_hiring,
      (SELECT count(*)::int
       FROM beneficiaries
       WHERE date_of_birth IS NULL
         OR NULLIF(trim(phone_number), '') IS NULL
         OR NULLIF(trim(location), '') IS NULL) AS profiles_requiring_updates,
      COALESCE((
        SELECT round(
          100.0 * count(*) FILTER (WHERE status = 'completed')
          / NULLIF(count(*), 0)
        )::int
        FROM journey_enrollments
      ), 0) AS completion_rate,
      COALESCE((
        SELECT round(
          100.0 * count(*) / NULLIF((SELECT count(*) FROM beneficiaries), 0)
        )::int
        FROM (
          SELECT DISTINCT beneficiary_id
          FROM journey_enrollments
          WHERE journey_step > 1
        ) progressed
      ), 0) AS progression_rate,
      COALESCE((
        SELECT round(100.0 * count(*) / NULLIF((SELECT count(*) FROM beneficiaries), 0))::int
        FROM beneficiaries
        WHERE placement_achieved_at IS NOT NULL
      ), 0) AS placement_rate
  `);
  return res.json(rows[0]);
});

router.get('/', async (req, res) => {
  const months = Number(req.query.months || 12);
  if (![3, 6, 12, 24].includes(months)) {
    return res.status(400).json({ error: 'months must be one of 3, 6, 12, or 24' });
  }

  const [summary, programs, recentActivity, impactOverTime] = await Promise.all([
    pool.query(
      `
      WITH period_beneficiaries AS (
        SELECT id
        FROM beneficiaries
        WHERE created_at >= date_trunc('month', CURRENT_DATE) - (($1::int - 1) * interval '1 month')
      ),
      latest_assessments AS (
        SELECT DISTINCT ON (beneficiary_id, program_id)
               beneficiary_id, program_id, id, eligible, assessed_at
        FROM eligibility_assessments
        ORDER BY beneficiary_id, program_id, assessed_at DESC, id DESC
      )
      SELECT
        (SELECT count(*)::int FROM period_beneficiaries) AS beneficiaries,
        (SELECT count(*)::int FROM programs) AS programs,
        (SELECT count(*)::int FROM programs WHERE status = 'active') AS active_programs,
        (SELECT count(*)::int FROM enrollments e JOIN period_beneficiaries pb ON pb.id = e.beneficiary_id WHERE e.status = 'active') AS active_enrollments,
        (SELECT count(DISTINCT e.beneficiary_id)::int FROM enrollments e JOIN period_beneficiaries pb ON pb.id = e.beneficiary_id WHERE e.status = 'active') AS currently_enrolled_beneficiaries,
        (SELECT count(*)::int FROM enrollments e JOIN period_beneficiaries pb ON pb.id = e.beneficiary_id WHERE e.status = 'completed') AS completed_enrollments,
        (SELECT count(DISTINCT e.beneficiary_id)::int FROM enrollments e JOIN period_beneficiaries pb ON pb.id = e.beneficiary_id WHERE e.status = 'completed') AS completed_beneficiaries,
        (SELECT count(*)::int FROM enrollments e JOIN period_beneficiaries pb ON pb.id = e.beneficiary_id) AS total_enrollments,
        (SELECT count(DISTINCT beneficiary_id)::int
         FROM (
           SELECT e.beneficiary_id
           FROM enrollments e
           JOIN period_beneficiaries pb ON pb.id = e.beneficiary_id
           GROUP BY e.beneficiary_id
           HAVING count(DISTINCT e.program_id) > 1
         ) progressed) AS progressed_beneficiaries,
        (SELECT count(DISTINCT beneficiary_id)::int
         FROM (
           SELECT la.beneficiary_id
           FROM latest_assessments la
           JOIN period_beneficiaries pb ON pb.id = la.beneficiary_id
           LEFT JOIN eligibility_reviews er
             ON er.beneficiary_id = la.beneficiary_id AND er.program_id = la.program_id
           WHERE CASE
             WHEN er.reviewed_at IS NOT NULL AND er.reviewed_at >= la.assessed_at
               THEN er.status = 'eligible'
             ELSE la.eligible
           END
           UNION
           SELECT er.beneficiary_id
           FROM eligibility_reviews er
           JOIN period_beneficiaries pb ON pb.id = er.beneficiary_id
           LEFT JOIN latest_assessments la
             ON la.beneficiary_id = er.beneficiary_id AND la.program_id = er.program_id
           WHERE la.id IS NULL AND er.status = 'eligible'
         ) eligible_people) AS eligible_next_step,
        (SELECT count(*)::int
         FROM beneficiaries b
         JOIN period_beneficiaries pb ON pb.id = b.id
         WHERE b.placement_achieved_at IS NOT NULL) AS successfully_placed,
        (SELECT count(*)::int FROM referrals r JOIN period_beneficiaries pb ON pb.id = r.beneficiary_id WHERE r.status = 'pending') AS pending_referrals,
        (SELECT count(*)::int
         FROM milestones m
         JOIN enrollments e ON e.id = m.enrollment_id
         JOIN period_beneficiaries pb ON pb.id = e.beneficiary_id) AS milestones,
        (SELECT count(*)::int
         FROM milestones m
         JOIN enrollments e ON e.id = m.enrollment_id
         JOIN period_beneficiaries pb ON pb.id = e.beneficiary_id
         WHERE m.completed_at IS NOT NULL) AS completed_milestones
      `,
      [months],
    ),
    pool.query(`
      SELECT p.id, p.name, p.description,
             count(DISTINCT e.beneficiary_id)::int AS beneficiaries,
             count(e.id) FILTER (WHERE e.status = 'active')::int AS active,
             count(e.id) FILTER (WHERE e.status = 'completed')::int AS completed
      FROM programs p
      LEFT JOIN enrollments e
        ON e.program_id = p.id
       AND e.beneficiary_id IN (
         SELECT id FROM beneficiaries
         WHERE created_at >= date_trunc('month', CURRENT_DATE) - (($1::int - 1) * interval '1 month')
       )
      GROUP BY p.id
      ORDER BY p.name
    `, [months]),
    pool.query(`
      SELECT activity.title, activity.description, activity.status,
             activity.occurred_at, b.full_name AS beneficiary_name
      FROM (
        SELECT beneficiary_id, 'Enrolled in ' || p.name AS title,
               ''::text AS description, e.status, e.created_at AS occurred_at
        FROM enrollments e JOIN programs p ON p.id = e.program_id
        UNION ALL
        SELECT e.beneficiary_id, m.title, m.description,
               CASE WHEN m.completed_at IS NOT NULL THEN 'completed' ELSE 'pending' END,
               COALESCE(m.completed_at, m.created_at)
        FROM milestones m JOIN enrollments e ON e.id = m.enrollment_id
        UNION ALL
        SELECT r.beneficiary_id, 'Referred to ' || p.name, r.notes, r.status, r.created_at
        FROM referrals r JOIN programs p ON p.id = r.target_program_id
      ) activity
      JOIN beneficiaries b ON b.id = activity.beneficiary_id
      ORDER BY activity.occurred_at DESC
      LIMIT 8
    `),
    pool.query(
      `
      WITH months AS (
        SELECT generate_series(
          date_trunc('month', CURRENT_DATE) - (($1::int - 1) * interval '1 month'),
          date_trunc('month', CURRENT_DATE),
          interval '1 month'
        )::date AS month_start
      )
      SELECT months.month_start,
             to_char(months.month_start, 'Mon') AS label,
             count(b.id)::int AS beneficiaries,
             count(b.id) FILTER (WHERE EXISTS (
               SELECT 1 FROM enrollments e
               WHERE e.beneficiary_id = b.id AND e.status = 'active'
             ))::int AS enrolled,
             count(b.id) FILTER (WHERE EXISTS (
               SELECT 1 FROM enrollments e
               WHERE e.beneficiary_id = b.id AND e.status = 'completed'
             ))::int AS completed,
             count(b.id) FILTER (WHERE b.placement_achieved_at IS NOT NULL)::int AS placed
      FROM months
      LEFT JOIN beneficiaries b
        ON b.created_at >= months.month_start
       AND b.created_at < months.month_start + interval '1 month'
      GROUP BY months.month_start
      ORDER BY months.month_start
      `,
      [months],
    ),
  ]);
  const metrics = summary.rows[0];
  const response = {
    ...metrics,
    completion_rate: metrics.total_enrollments
      ? Math.round((metrics.completed_enrollments / metrics.total_enrollments) * 100)
      : 0,
    progression_rate: metrics.beneficiaries
      ? Math.round((metrics.progressed_beneficiaries / metrics.beneficiaries) * 100)
      : 0,
    program_summary: programs.rows,
    recent_activity: recentActivity.rows,
    impact_over_time: impactOverTime.rows,
    report_months: months,
  };
  return res.json(response);
});

module.exports = router;
