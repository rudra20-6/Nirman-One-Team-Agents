/** Aggregate queries shared by Overview, Stats and Ask. Every number on screen comes from one of these. */
import { sql } from "drizzle-orm";
import { rows } from "@/db/client";

export async function headline() {
  const [h] = await rows<{
    people: number;
    records: number;
    portals: number;
    multi: number;
    enrolments: number;
    review: number;
    outreach: number;
    merged: number;
  }>(sql`
    SELECT
      (SELECT count(*) FROM persons WHERE status = 'active')::int AS people,
      (SELECT count(*) FROM source_records)::int AS records,
      (SELECT count(DISTINCT portal) FROM source_records)::int AS portals,
      (SELECT count(*) FROM (SELECT n1_id FROM enrollments GROUP BY n1_id HAVING count(DISTINCT program) >= 2) x)::int AS multi,
      (SELECT count(*) FROM enrollments)::int AS enrolments,
      (SELECT count(*) FROM match_reviews WHERE status = 'open')::int AS review,
      (SELECT count(*) FROM outreach WHERE status = 'open')::int AS outreach,
      (SELECT count(*) FROM persons WHERE status = 'merged')::int AS merged`);
  return h;
}

export async function programStatus() {
  return rows<{ program: string; status: string; n: number }>(sql`
    SELECT program, status, count(*)::int AS n FROM enrollments GROUP BY 1, 2`);
}

/**
 * The lifecycle funnel as flows between stages, one count per person (not per enrolment).
 * Stage 1: came through School Adoption, or joined later.
 * Stage 2: first course (Skills or Women in Tech), or none yet.
 * Stage 3: Impact Hiring outcome.
 */
export async function lifecycleFlows() {
  const r = await rows<{ entry: string; course: string; outcome: string; n: number }>(sql`
    WITH p AS (
      SELECT n1_id,
        bool_or(program = 'SCHOOL') AS school,
        bool_or(program = 'SKILLS') AS skills,
        bool_or(program = 'WIT') AS wit,
        bool_or(program = 'HIRING') AS hiring,
        bool_or((program = 'HIRING' AND status = 'placed') OR (program = 'WIT' AND status = 'placed')) AS placed,
        bool_or(program = 'HIRING' AND status = 'left_job') AS left_job
      FROM enrollments GROUP BY n1_id
    )
    SELECT
      CASE WHEN school THEN 'School Adoption' ELSE 'Joined after school' END AS entry,
      CASE WHEN wit THEN 'Women in Tech' WHEN skills THEN 'Skill centres' ELSE 'No course yet' END AS course,
      CASE WHEN placed THEN 'Placed in a job' WHEN left_job THEN 'Left job' WHEN hiring THEN 'Seeking a job' ELSE 'Not in Impact Hiring' END AS outcome,
      count(*)::int AS n
    FROM p GROUP BY 1, 2, 3`);
  return r;
}

/** The person whose records were most scattered across portals: the "before / after" story for the demo. */
export async function mostScattered() {
  const [r] = await rows<{ n1_id: string; full_name: string; portals: number; records: number }>(sql`
    SELECT s.n1_id, p.full_name, count(DISTINCT s.portal)::int AS portals, count(*)::int AS records
    FROM source_records s JOIN persons p ON p.n1_id = s.n1_id
    WHERE p.status = 'active'
    GROUP BY 1, 2 ORDER BY 3 DESC, 4 DESC, 1 LIMIT 1`);
  if (!r) return null;
  const recs = await rows<{ portal: string; portal_record_id: string; name: string; phone: string | null; dob: string | null; match_rule: string; match_score: number | null }>(sql`
    SELECT portal, portal_record_id, norm->>'fullName' AS name, norm->>'phone' AS phone, norm->>'dob' AS dob, match_rule, match_score
    FROM source_records WHERE n1_id = ${r.n1_id} ORDER BY id`);
  return { ...r, recs };
}

export async function recordsPerPortal() {
  return rows<{ portal: string; records: number; people: number }>(sql`
    SELECT portal, count(*)::int AS records, count(DISTINCT n1_id)::int AS people FROM source_records GROUP BY 1`);
}

export async function outreachByRule() {
  return rows<{ rule_id: string; n: number }>(sql`SELECT rule_id, count(*)::int AS n FROM outreach WHERE status = 'open' GROUP BY 1 ORDER BY 2 DESC`);
}
