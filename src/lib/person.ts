/** Everything about one person, for Person 360, Ask (person mode) and the signup result card. */
import { sql } from "drizzle-orm";
import { rows, getDb, schema } from "@/db/client";
import { checkEligibility, type EligibilityRules, type EligibilityResult } from "./eligibility";
import { PROGRAMS } from "./programs";
import { getPrograms } from "./programs-db";

export type PersonRow = typeof schema.persons.$inferSelect;

export interface Enrollment {
  id: number;
  program: string;
  ref: string;
  status: string;
  course: string | null;
  batch_id: string | null;
  site_id: string | null;
  site_name: string | null;
  started_on: string | null;
  ended_on: string | null;
  details: Record<string, unknown>;
}
export interface EventRow {
  id: number;
  program: string | null;
  type: string;
  occurred_on: string;
  title: string;
  details: Record<string, unknown>;
}
export interface SourceRow {
  id: number;
  portal: string;
  portal_record_id: string;
  channel: string;
  match_rule: string | null;
  match_score: number | null;
  created_at: string;
  file_name: string | null;
  norm: Record<string, unknown>;
  raw: Record<string, unknown>;
}
export interface OutreachRow {
  id: number;
  rule_id: string;
  kind: string;
  owner_program: string;
  target_program: string | null;
  reason: string;
  priority: number;
  status: string;
  suggested_batch_id: string | null;
  note: string | null;
  last_contacted_at: string | null;
}
export interface MessageRow {
  id: number;
  channel: string;
  to_address: string;
  subject: string | null;
  body: string;
  status: string;
  provider: string;
  sent_by: string | null;
  created_at: string;
}

export async function programRules(): Promise<Record<string, EligibilityRules>> {
  const db = await getDb();
  const r = await db.select({ code: schema.programs.code, eligibility: schema.programs.eligibility }).from(schema.programs);
  const out: Record<string, EligibilityRules> = Object.fromEntries(PROGRAMS.map((p) => [p.code, p.eligibility]));
  for (const x of r) out[x.code] = x.eligibility as EligibilityRules;
  return out;
}

export function eligibilityFor(p: PersonRow, enrollments: { program: string; status: string }[], rules: EligibilityRules, today = new Date()): EligibilityResult {
  return checkEligibility(
    {
      gender: p.gender,
      dob: p.dob,
      educationLevel: p.educationLevel,
      educationStatus: p.educationStatus,
      degree: p.degree,
      passoutYear: p.passoutYear,
      phone: p.phone,
      guardianPhone: p.guardianPhone,
      consentGuardian: p.consentGuardian,
      district: p.district,
      enrollments,
    },
    rules,
    today,
  );
}

export async function getPerson(n1Id: string) {
  const db = await getDb();
  let [p] = await db.select().from(schema.persons).where(sql`${schema.persons.n1Id} = ${n1Id}`).limit(1);
  let redirectedFrom: string | null = null;
  if (p?.status === "merged" && p.mergedInto) {
    redirectedFrom = p.n1Id;
    [p] = await db.select().from(schema.persons).where(sql`${schema.persons.n1Id} = ${p.mergedInto}`).limit(1);
  }
  if (!p) return null;
  const id = p.n1Id;
  const [enrollments, events, sources, outreach, messages, mergedIds, reviews, rules] = await Promise.all([
    rows<Enrollment>(sql`SELECT e.id, e.program, e.ref, e.status, e.course, e.batch_id, e.site_id, s.name AS site_name, e.started_on, e.ended_on, e.details
      FROM enrollments e LEFT JOIN sites s ON s.id = e.site_id WHERE e.n1_id = ${id} ORDER BY e.started_on NULLS LAST, e.id`),
    rows<EventRow>(sql`SELECT id, program, type, occurred_on, title, details FROM events WHERE n1_id = ${id} ORDER BY occurred_on, id`),
    rows<SourceRow>(sql`SELECT s.id, s.portal, s.portal_record_id, s.channel, s.match_rule, s.match_score, s.created_at, r.file_name, s.norm, s.raw
      FROM source_records s LEFT JOIN import_runs r ON r.id = s.import_run_id WHERE s.n1_id = ${id} ORDER BY s.id`),
    rows<OutreachRow>(sql`SELECT id, rule_id, kind, owner_program, target_program, reason, priority, status, suggested_batch_id, note, last_contacted_at
      FROM outreach WHERE n1_id = ${id} ORDER BY (status = 'open') DESC, priority, id`),
    rows<MessageRow>(sql`SELECT id, channel, to_address, subject, body, status, provider, sent_by, created_at FROM messages WHERE n1_id = ${id} ORDER BY id DESC LIMIT 30`),
    rows<{ n1_id: string }>(sql`SELECT n1_id FROM persons WHERE merged_into = ${id}`),
    rows<{ id: number; score: number; candidate_n1: string; provisional_n1: string | null }>(sql`SELECT id, score, candidate_n1, provisional_n1 FROM match_reviews
      WHERE status = 'open' AND (candidate_n1 = ${id} OR provisional_n1 = ${id})`),
    programRules(),
  ]);
  const allPrograms = await getPrograms();
  const eligibility = Object.fromEntries(
    allPrograms.map((prog) => [prog.code, eligibilityFor(p, enrollments, rules[prog.code] ?? prog.eligibility ?? {})]),
  ) as Record<string, EligibilityResult>;
  return { person: p, redirectedFrom, enrollments, events, sources, outreach, messages, mergedIds: mergedIds.map((m) => m.n1_id), reviews, eligibility };
}

export type PersonBundle = NonNullable<Awaited<ReturnType<typeof getPerson>>>;
