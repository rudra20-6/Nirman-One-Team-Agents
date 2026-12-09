/**
 * The semantic catalog: the ONLY things Ask Nirmaan can count, group by or filter on.
 * The model never writes SQL. It picks from this list; a deterministic compiler turns the pick into a query.
 * Anything not in here is something the system does not hold, and the answer is a refusal that says so.
 */

export type Source = "enrolments" | "people" | "outreach";

export interface Dim {
  label: string;
  expr: string;
  /** values are matched exactly, case-insensitively, or by "contains" */
  match: "exact" | "like" | "number";
  values?: string[];
  order?: "asc";
}

const AGE = `CASE WHEN p.dob IS NULL THEN 'unknown' WHEN date_part('year', age(CURRENT_DATE, p.dob)) < 18 THEN 'under 18' WHEN date_part('year', age(CURRENT_DATE, p.dob)) < 25 THEN '18-24' WHEN date_part('year', age(CURRENT_DATE, p.dob)) < 35 THEN '25-34' ELSE '35+' END`;

const PERSON_DIMS: Record<string, Dim> = {
  gender: { label: "Gender", expr: "p.gender", match: "exact", values: ["F", "M", "O"] },
  district: { label: "District", expr: "p.district", match: "exact" },
  education: { label: "Education", expr: "p.education_level", match: "exact", values: ["class_5", "class_6", "class_7", "class_8", "class_9", "class_10", "class_12", "diploma", "graduate", "postgraduate"] },
  age_band: { label: "Age group", expr: AGE, match: "exact", values: ["under 18", "18-24", "25-34", "35+", "unknown"], order: "asc" },
};

export const CATALOG: Record<Source, { from: string; dims: Record<string, Dim>; metrics: Record<string, { label: string; expr: string; unit?: string; note?: string }>; defaultMetric: string }> = {
  enrolments: {
    from: `FROM enrollments e JOIN persons p ON p.n1_id = e.n1_id AND p.status = 'active' LEFT JOIN sites s ON s.id = e.site_id`,
    dims: {
      program: { label: "Program", expr: "e.program", match: "exact", values: ["SCHOOL", "SKILLS", "WIT", "HIRING"] },
      status: { label: "Status", expr: "e.status", match: "exact", values: ["applied", "active", "completed", "dropped", "placed", "left_job"] },
      course: { label: "Course", expr: "e.course", match: "like" },
      centre: { label: "Centre / site", expr: "s.name", match: "like" },
      batch: { label: "Batch", expr: "e.batch_id", match: "like" },
      year_started: { label: "Year started", expr: "date_part('year', e.started_on)::int", match: "number", order: "asc" },
      ...PERSON_DIMS,
    },
    metrics: {
      people: { label: "People (each counted once)", expr: "count(DISTINCT p.n1_id)" },
      enrolments: { label: "Enrolments", expr: "count(*)", note: "one person can have several enrolments" },
      completion_rate: { label: "Completion rate", unit: "%", expr: "round(100.0 * count(*) FILTER (WHERE e.status IN ('completed','placed')) / NULLIF(count(*) FILTER (WHERE e.status IN ('completed','placed','dropped')), 0), 1)", note: "of enrolments that have finished (completed or dropped); still-running ones are excluded" },
      dropout_rate: { label: "Dropout rate", unit: "%", expr: "round(100.0 * count(*) FILTER (WHERE e.status = 'dropped') / NULLIF(count(*) FILTER (WHERE e.status IN ('completed','placed','dropped')), 0), 1)", note: "of enrolments that have finished" },
      placement_rate: { label: "Placement rate", unit: "%", expr: "round(100.0 * count(*) FILTER (WHERE e.status IN ('placed','left_job')) / NULLIF(count(*), 0), 1)", note: "meaningful for Impact Hiring and Women in Tech" },
      avg_attendance: { label: "Average attendance", unit: "%", expr: "round(avg((e.details->>'attendancePct')::numeric), 1)", note: "School and skill-centre records only" },
      avg_salary: { label: "Average monthly salary", unit: "₹", expr: "round(avg((e.details->>'monthlySalary')::numeric))", note: "Impact Hiring placements only" },
    },
    defaultMetric: "people",
  },
  people: {
    from: `FROM persons p`,
    dims: PERSON_DIMS,
    metrics: {
      people: { label: "People", expr: "count(*)" },
      multi_program_people: { label: "People in two or more programs", expr: "count(*) FILTER (WHERE (SELECT count(DISTINCT x.program) FROM enrollments x WHERE x.n1_id = p.n1_id) >= 2)" },
      no_enrolment_people: { label: "People with no enrolment", expr: "count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM enrollments x WHERE x.n1_id = p.n1_id))" },
    },
    defaultMetric: "people",
  },
  outreach: {
    from: `FROM outreach o JOIN persons p ON p.n1_id = o.n1_id`,
    dims: {
      rule: { label: "Reach-out rule", expr: "o.rule_id", match: "exact" },
      team: { label: "Team", expr: "o.owner_program", match: "exact", values: ["SCHOOL", "SKILLS", "WIT", "HIRING"] },
      outreach_status: { label: "Outreach status", expr: "o.status", match: "exact", values: ["open", "contacted", "enrolled", "not_interested", "unreachable", "dismissed", "closed"] },
      kind: { label: "Kind", expr: "o.kind", match: "exact", values: ["next_step", "support"] },
      gender: PERSON_DIMS.gender,
      district: PERSON_DIMS.district,
    },
    metrics: { items: { label: "Reach-out items", expr: "count(*)" }, people: { label: "People to reach out to", expr: "count(DISTINCT o.n1_id)" } },
    defaultMetric: "people",
  },
};

export const FIELD_DOC = Object.entries(CATALOG)
  .map(([src, c]) => `source "${src}": metrics [${Object.keys(c.metrics).join(", ")}]; dimensions/filters [${Object.entries(c.dims).map(([k, d]) => (d.values ? `${k}={${d.values.join("|")}}` : k)).join(", ")}]`)
  .join("\n");

