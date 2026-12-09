/** Queries behind the Stats tab. All counts are per enrolment unless the name says "people". */
import { sql } from "drizzle-orm";
import { rows } from "@/db/client";

const prog = (p: string | null, col = sql`e.program`) => (p ? sql`AND ${col} = ${p}` : sql``);

export async function enrolmentsByYear(program: string | null) {
  return rows<{ year: number; program: string; n: number }>(sql`
    SELECT date_part('year', e.started_on)::int AS year, e.program, count(*)::int AS n
    FROM enrollments e WHERE e.started_on IS NOT NULL AND e.started_on <= CURRENT_DATE ${prog(program)}
    GROUP BY 1, 2 ORDER BY 1`);
}

/** Of the people who passed Class 10 in an adopted school in year Y, how many later joined a course or Impact Hiring. Needs one ID per person. */
export async function schoolCohorts() {
  return rows<{ year: number; passed: number; course: number; hiring: number; placed: number }>(sql`
    WITH later AS (
      SELECT n1_id,
        bool_or(program IN ('SKILLS','WIT')) AS course,
        bool_or(program = 'HIRING') AS hiring,
        bool_or(status = 'placed') AS placed
      FROM enrollments WHERE program <> 'SCHOOL' GROUP BY n1_id
    )
    SELECT date_part('year', e.ended_on)::int AS year, count(*)::int AS passed,
      count(*) FILTER (WHERE l.course)::int AS course,
      count(*) FILTER (WHERE l.hiring)::int AS hiring,
      count(*) FILTER (WHERE l.placed)::int AS placed
    FROM enrollments e LEFT JOIN later l ON l.n1_id = e.n1_id
    WHERE e.program = 'SCHOOL' AND e.status = 'completed' AND e.ended_on IS NOT NULL
    GROUP BY 1 HAVING count(*) >= 50 ORDER BY 1`);
}

export async function courseOutcomes(program: string | null) {
  return rows<{ program: string; course: string; total: number; active: number; completed: number; dropped: number; certified: number; placed: number }>(sql`
    SELECT e.program, e.course, count(*)::int AS total,
      count(*) FILTER (WHERE e.status IN ('active','applied'))::int AS active,
      count(*) FILTER (WHERE e.status IN ('completed','placed'))::int AS completed,
      count(*) FILTER (WHERE e.status = 'dropped')::int AS dropped,
      count(*) FILTER (WHERE (e.details->>'certified')::boolean IS TRUE OR e.details->>'certificate' IS NOT NULL)::int AS certified,
      count(*) FILTER (WHERE e.status = 'placed')::int AS placed
    FROM enrollments e WHERE e.program IN ('SKILLS','WIT') AND e.course IS NOT NULL ${prog(program)}
    GROUP BY 1, 2 HAVING count(*) >= 20 ORDER BY total DESC`);
}

export async function dropoutReasons(program: string | null) {
  return rows<{ reason: string; n: number }>(sql`
    SELECT COALESCE(NULLIF(e.details->>'dropoutReason', ''), 'Not recorded') AS reason, count(*)::int AS n
    FROM enrollments e WHERE e.status = 'dropped' AND e.program IN ('SKILLS','WIT') ${prog(program)}
    GROUP BY 1 ORDER BY 2 DESC`);
}

/** Job retention at 3, 6 and 12 months, among placements old enough to have reached each check. */
export async function retention() {
  const [r] = await rows<{ c90: number; k90: number; c180: number; k180: number; c365: number; k365: number }>(sql`
    SELECT
      count(*) FILTER (WHERE details->>'retention90' IS NOT NULL)::int AS c90,
      count(*) FILTER (WHERE details->>'retention90' = 'Active')::int AS k90,
      count(*) FILTER (WHERE details->>'retention180' IS NOT NULL)::int AS c180,
      count(*) FILTER (WHERE details->>'retention180' = 'Active')::int AS k180,
      count(*) FILTER (WHERE details->>'retention365' IS NOT NULL)::int AS c365,
      count(*) FILTER (WHERE details->>'retention365' = 'Active')::int AS k365
    FROM enrollments WHERE program = 'HIRING'`);
  return [
    { check: "3 months", reached: r.c90, retained: r.k90 },
    { check: "6 months", reached: r.c180, retained: r.k180 },
    { check: "12 months", reached: r.c365, retained: r.k365 },
  ];
}

export async function placementsBySource() {
  return rows<{ source: string; registered: number; placed: number; median_salary: number | null }>(sql`
    SELECT COALESCE(details->>'source', 'Unknown') AS source, count(*)::int AS registered,
      count(*) FILTER (WHERE status IN ('placed','left_job'))::int AS placed,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY (details->>'monthlySalary')::numeric) AS median_salary
    FROM enrollments WHERE program = 'HIRING' GROUP BY 1 ORDER BY 2 DESC`);
}

export async function byDistrict(program: string | null) {
  return rows<{ district: string; people: number }>(sql`
    SELECT COALESCE(p.district, 'unknown') AS district, count(DISTINCT p.n1_id)::int AS people
    FROM persons p JOIN enrollments e ON e.n1_id = p.n1_id WHERE p.status = 'active' ${prog(program)}
    GROUP BY 1 ORDER BY 2 DESC LIMIT 12`);
}

export async function womenShare() {
  return rows<{ program: string; women: number; total: number }>(sql`
    SELECT e.program, count(DISTINCT e.n1_id) FILTER (WHERE p.gender = 'F')::int AS women, count(DISTINCT e.n1_id)::int AS total
    FROM enrollments e JOIN persons p ON p.n1_id = e.n1_id GROUP BY 1`);
}

export interface BatchRow {
  id: string;
  program: string;
  course: string;
  site: string;
  district: string | null;
  start_date: string;
  end_date: string;
  status: string;
  capacity: number;
  enrolled: number;
  active: number;
  completed: number;
  dropped: number;
  certified: number;
}

export async function batchCount(program: string | null, status: string | null) {
  const [r] = await rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM batches b WHERE 1=1 ${prog(program, sql`b.program`)} ${status ? sql`AND b.status = ${status}` : sql``}`);
  return r.n;
}

export async function batchTable(program: string | null, status: string | null, limit = 10, offset = 0) {
  return rows<BatchRow>(sql`
    SELECT b.id, b.program, b.course, s.name AS site, s.district, b.start_date, b.end_date, b.status, b.capacity,
      count(e.id)::int AS enrolled,
      count(e.id) FILTER (WHERE e.status IN ('active','applied'))::int AS active,
      count(e.id) FILTER (WHERE e.status IN ('completed','placed'))::int AS completed,
      count(e.id) FILTER (WHERE e.status = 'dropped')::int AS dropped,
      count(e.id) FILTER (WHERE (e.details->>'certified')::boolean IS TRUE OR e.details->>'certificate' IS NOT NULL)::int AS certified
    FROM batches b JOIN sites s ON s.id = b.site_id LEFT JOIN enrollments e ON e.batch_id = b.id
    WHERE 1=1 ${prog(program, sql`b.program`)} ${status ? sql`AND b.status = ${status}` : sql``}
    GROUP BY b.id, s.name, s.district ORDER BY b.start_date DESC, b.id LIMIT ${limit} OFFSET ${offset}`);
}

export async function batchSummary(program: string | null) {
  return rows<{ status: string; batches: number; capacity: number; enrolled: number }>(sql`
    SELECT b.status, count(DISTINCT b.id)::int AS batches, sum(b.capacity)::int AS capacity,
      (SELECT count(*) FROM enrollments e JOIN batches bb ON bb.id = e.batch_id WHERE bb.status = b.status ${prog(program, sql`bb.program`)})::int AS enrolled
    FROM batches b WHERE 1=1 ${prog(program, sql`b.program`)} GROUP BY 1`);
}

/** People per state and program (distinct people), for the India map. */
export async function geoCounts() {
  const { stateOf } = await import("./geo");
  const r = await rows<{ district: string | null; program: string; n: number }>(sql`
    SELECT p.district, e.program, count(DISTINCT p.n1_id)::int AS n
    FROM enrollments e JOIN persons p ON p.n1_id = e.n1_id WHERE p.status = 'active' GROUP BY 1, 2`);
  const acc = new Map<string, number>();
  for (const x of r) {
    const st = stateOf(x.district);
    if (!st) continue;
    acc.set(`${st}|${x.program}`, (acc.get(`${st}|${x.program}`) ?? 0) + x.n);
  }
  return [...acc].map(([k, n]) => ({ state: k.split("|")[0], program: k.split("|")[1], n }));
}
