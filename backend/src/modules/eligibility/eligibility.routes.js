const express = require('express');
const pool = require('../../db');

const router = express.Router();

router.get('/', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT count(*)::int AS programs_with_rules
     FROM programs
     WHERE eligibility_rules <> '{}'::jsonb`,
  );
  const configured = rows[0].programs_with_rules > 0;
  res.json({
    automatic_rules_configured: configured,
    programs_with_rules: rows[0].programs_with_rules,
    message: configured
      ? 'Program eligibility rules are configured and can be evaluated automatically.'
      : 'No program eligibility rules are configured yet.',
  });
});

router.get('/applications', async (req, res) => {
  const { rows } = await pool.query(
    `WITH application_pairs AS (
       SELECT beneficiary_id, program_id FROM eligibility_assessments
       UNION
       SELECT beneficiary_id, program_id FROM eligibility_reviews
     ),
     latest_assessments AS (
       SELECT DISTINCT ON (beneficiary_id, program_id)
              beneficiary_id, program_id, id, eligible, checks, assessed_at
       FROM eligibility_assessments
       ORDER BY beneficiary_id, program_id, assessed_at DESC, id DESC
     ),
     application_dates AS (
       SELECT beneficiary_id, program_id, min(assessed_at) AS application_date
       FROM eligibility_assessments
       GROUP BY beneficiary_id, program_id
     )
     SELECT b.id AS beneficiary_id, b.full_name AS beneficiary_name,
            p.id AS program_id, p.name AS program_name,
            la.id AS assessment_id, COALESCE(la.checks, '[]'::jsonb) AS checks,
            ad.application_date,
            er.status AS review_status, er.notes AS review_notes,
            er.reviewer_name, er.reviewed_at AS review_date
     FROM application_pairs ap
     JOIN beneficiaries b ON b.id = ap.beneficiary_id
     JOIN programs p ON p.id = ap.program_id
     LEFT JOIN latest_assessments la
       ON la.beneficiary_id = ap.beneficiary_id AND la.program_id = ap.program_id
     LEFT JOIN application_dates ad
       ON ad.beneficiary_id = ap.beneficiary_id AND ad.program_id = ap.program_id
     LEFT JOIN eligibility_reviews er
       ON er.beneficiary_id = ap.beneficiary_id AND er.program_id = ap.program_id
     ORDER BY COALESCE(ad.application_date, er.reviewed_at) DESC NULLS LAST,
              b.full_name, p.name`,
  );
  res.json(rows.map((application) => {
    const checks = Array.isArray(application.checks) ? application.checks : [];
    const passedChecks = checks.filter((check) => check.passed === true);
    const failedChecks = checks.filter((check) => check.passed !== true);
    const missingDocuments = failedChecks
      .filter((check) => check.key === 'documents')
      .flatMap((check) => check.missing_documents || [check.message]);
    const reason = application.review_notes
      || (failedChecks.length > 0
        ? failedChecks.map((check) => check.message).join(' ')
        : checks.length > 0
          ? 'Meets all criteria.'
          : 'Review recorded without an eligibility assessment.');

    return {
      ...application,
      status: application.review_status || 'pending',
      score: checks.length > 0 ? Math.round((passedChecks.length / checks.length) * 100) : null,
      reason,
      criteria_matched: passedChecks.map((check) => check.label),
      missing_documents: missingDocuments,
    };
  }));
});

module.exports = router;
