/**
 * Reach out: who each program team should contact, and why.
 *
 * "next_step" items move someone to the next stage (school leaver -> skilling, certified -> Impact Hiring).
 * "support" items catch people who need help (dropped out, left a job, falling attendance).
 * Every item has a rule ID, a plain reason, the target program's eligibility verdict and, where it makes sense,
 * a suggested upcoming batch with free seats near the person.
 */
import { sql } from "drizzle-orm";
import { getDb, schema } from "@/db/client";
import { ageOn, districtRegion } from "./normalize";
import { checkEligibility } from "./eligibility";
import { PROGRAM_BY_CODE, programName, type ProgramCode } from "./programs";

export { RULES, RULE_BY_ID, type RuleDef } from "./outreach-rules";
import { RULE_BY_ID } from "./outreach-rules";

type P = typeof schema.persons.$inferSelect;
type E = { n1Id: string; program: string; status: string; ref: string; course: string | null; batchId: string | null; startedOn: string | null; endedOn: string | null; details: Record<string, unknown>; siteId: string | null };

interface Item {
  n1Id: string;
  ruleId: string;
  reason: string;
  priority: number;
  suggestedBatchId: string | null;
}

const DAY = 86400000;
const daysSince = (iso: string | null | undefined, today: Date) => (iso ? Math.floor((today.getTime() - new Date(iso + "T00:00:00Z").getTime()) / DAY) : Infinity);

export async function computeOutreach(only?: string[], today = new Date()) {
  const db = await getDb();
  const filter = only?.length ? sql`AND n1_id IN (${sql.join(only.map((x) => sql`${x}`), sql`, `)})` : sql``;
  const persons = (await db.execute(sql`SELECT * FROM persons WHERE status = 'active' ${filter}`)).rows as Record<string, unknown>[];
  const enr = (await db.execute(sql`SELECT n1_id, program, status, ref, course, batch_id, started_on, ended_on, details, site_id FROM enrollments WHERE 1=1 ${filter}`)).rows as Record<string, unknown>[];
  const calls = (await db.execute(sql`SELECT n1_id, occurred_on, details FROM events WHERE type = 'helpline_call' ${filter}`)).rows as Record<string, unknown>[];
  const batchFill = (await db.execute(sql`
      SELECT b.id, b.program, b.course, b.start_date, b.capacity, s.district,
             (SELECT count(*) FROM enrollments e WHERE e.batch_id = b.id AND e.status IN ('applied','active'))::int AS filled
      FROM batches b JOIN sites s ON s.id = b.site_id
      WHERE b.status = 'upcoming' ORDER BY b.start_date`)).rows as { id: string; program: string; course: string; start_date: string; capacity: number; district: string; filled: number }[];

  const byN1 = new Map<string, E[]>();
  for (const e of enr) {
    const x: E = {
      n1Id: e.n1_id as string,
      program: e.program as string,
      status: e.status as string,
      ref: e.ref as string,
      course: e.course as string | null,
      batchId: e.batch_id as string | null,
      startedOn: e.started_on ? String(e.started_on).slice(0, 10) : null,
      endedOn: e.ended_on ? String(e.ended_on).slice(0, 10) : null,
      details: (e.details ?? {}) as Record<string, unknown>,
      siteId: e.site_id as string | null,
    };
    const l = byN1.get(x.n1Id) ?? [];
    l.push(x);
    byN1.set(x.n1Id, l);
  }
  const callsBy = new Map<string, { date: string; category: string }[]>();
  for (const c of calls) {
    const l = callsBy.get(c.n1_id as string) ?? [];
    l.push({ date: String(c.occurred_on).slice(0, 10), category: String((c.details as Record<string, unknown>)?.category ?? "") });
    callsBy.set(c.n1_id as string, l);
  }
  // seats left per batch, consumed as we suggest
  const seats = new Map(batchFill.map((b) => [b.id, b.capacity - b.filled]));
  function suggest(program: ProgramCode, district: string | null): string | null {
    const region = districtRegion(district);
    const open = batchFill.filter((b) => b.program === program && (seats.get(b.id) ?? 0) > 0);
    const near = open.filter((b) => districtRegion(b.district?.toLowerCase()) === region);
    const pickB = near[0] ?? open[0];
    if (!pickB) return null;
    seats.set(pickB.id, (seats.get(pickB.id) ?? 0) - 1);
    return pickB.id;
  }

  const items: Item[] = [];
  const year = today.getUTCFullYear();
  for (const raw of persons) {
    const p = camelRow(raw) as unknown as P;
    if (!p.consentReferral) continue;
    const list = byN1.get(p.n1Id) ?? [];
    const has = (prog: string, st?: string[]) => list.some((e) => e.program === prog && (!st || st.includes(e.status)));
    const age = ageOn(p.dob as string | null, today);
    const elig = (prog: ProgramCode) =>
      checkEligibility(
        { gender: p.gender, dob: p.dob as string | null, educationLevel: p.educationLevel, educationStatus: p.educationStatus, degree: p.degree, passoutYear: p.passoutYear, phone: p.phone, guardianPhone: p.guardianPhone, consentGuardian: p.consentGuardian, district: p.district, enrollments: list },
        PROGRAM_BY_CODE[prog].eligibility,
        today,
      ).verdict;
    const add = (ruleId: string, reason: string, priority: number, target?: ProgramCode) =>
      items.push({ n1Id: p.n1Id, ruleId, reason, priority, suggestedBatchId: target && (target === "SKILLS" || target === "WIT") ? suggest(target, p.district) : null });

    const school = list.find((e) => e.program === "SCHOOL");
    const inCourse = has("SKILLS") || has("WIT");
    const inHiring = has("HIRING");

    // school leaver -> skilling
    if (school?.status === "completed" && !inCourse && !inHiring && age !== null && age >= 17 && age <= 35 && elig("SKILLS") !== "not_eligible") {
      const yrs = p.passoutYear ? year - p.passoutYear : null;
      add("R-SCH-SKL", `Passed Class 10 at ${school.details.school ?? "an adopted school"}${p.passoutYear ? ` in ${p.passoutYear}` : ""}. Now ${age}, not in any course or job programme.`, yrs !== null && yrs <= 2 ? 1 : 2, "SKILLS");
    }
    // dropout -> vocational
    if (school?.status === "dropped" && !inCourse && age !== null && age >= 16 && age <= 35)
      add("R-SCH-DROP", `Left ${school.details.school ?? "school"} in Class ${school.details.class ?? "?"}. Now ${age}; a vocational course may suit.`, 2, "SKILLS");
    // woman graduate -> WIT
    const grad = p.educationLevel === "graduate" || p.educationLevel === "postgraduate";
    if (p.gender === "F" && grad && !has("WIT") && age !== null && age <= 27 && p.passoutYear && p.passoutYear >= year - 3 && elig("WIT") !== "not_eligible")
      add("R-GRAD-WIT", `${p.degree ?? "Graduate"} ${p.educationStatus === "studying" ? "final year" : `(${p.passoutYear})`}, age ${age}. Not in Women in Tech.`, p.educationStatus === "studying" ? 2 : 1, "WIT");
    // recent graduate -> hiring
    if (grad && !inHiring && !list.some((e) => (e.program === "SKILLS" || e.program === "WIT") && ["active", "applied"].includes(e.status)) && p.passoutYear && p.passoutYear >= year - 2 && p.educationStatus !== "studying" && !(p.gender === "F" && !has("WIT") && age !== null && age <= 27))
      add("R-GRAD-HIR", `${p.degree ?? "Graduate"} (${p.passoutYear}), not registered with Impact Hiring.`, 3, "HIRING");
    // certified -> hiring
    const cert = list.find((e) => (e.program === "SKILLS" && e.status === "completed" && e.details.certified) || (e.program === "WIT" && e.status === "completed" && e.details.certificate));
    if (cert && !inHiring && !has("WIT", ["placed"])) {
      const d = daysSince(cert.endedOn ?? cert.startedOn, today);
      add("R-CERT-HIR", `Certified in ${cert.course} (${programName(cert.program)})${cert.endedOn ? ` on ${cert.endedOn}` : ""}. Never registered for placement.`, d <= 120 ? 1 : 2, "HIRING");
    }
    // helpline enquiry
    const enq = (callsBy.get(p.n1Id) ?? []).filter((c) => ["Skilling courses", "Job search"].includes(c.category) && daysSince(c.date, today) <= 365);
    if (enq.length && !inCourse && !inHiring && age !== null && age >= 17)
      add("R-HLP-ENQ", `Asked Vidya Helpline about "${enq[0].category.toLowerCase()}" on ${enq[0].date}. Not enrolled anywhere.`, 1, "SKILLS");
    // left job early
    const left = list.find((e) => e.program === "HIRING" && e.status === "left_job");
    if (left) {
      const when = left.details.retention90 === "Left" ? "3" : left.details.retention180 === "Left" ? "6" : "12";
      add("R-HIR-LEFT", `Left ${left.details.employer ?? "the job"} (${left.details.role ?? "role"}) before the ${when}-month check. Offer re-placement or re-skilling.`, 1);
    }
    // job seeker waiting
    const seek = list.find((e) => e.program === "HIRING" && e.status === "active");
    if (seek && daysSince(seek.startedOn, today) > 60)
      add("R-HIR-WAIT", `Registered for placement on ${seek.startedOn} (${Math.round(daysSince(seek.startedOn, today) / 30)} months ago), still not placed.`, 2);
    // dropped a course
    const drop = list.find((e) => (e.program === "SKILLS" || e.program === "WIT") && e.status === "dropped" && daysSince(e.endedOn ?? e.startedOn, today) <= 548);
    if (drop && !list.some((e) => (e.program === "SKILLS" || e.program === "WIT") && e !== drop && (e.startedOn ?? "") > (drop.startedOn ?? "")))
      add("R-SKL-DROP", `Dropped out of ${drop.course}${drop.details.dropoutReason ? ` (reason given: ${String(drop.details.dropoutReason).toLowerCase()})` : ""}. Has not re-enrolled.`, 2, "SKILLS");
    // attendance
    if (school?.status === "active" && typeof school.details.attendancePct === "number" && school.details.attendancePct < 60)
      add("R-SCH-ATT", `Attendance ${school.details.attendancePct}% in Class ${school.details.class}. Counsellor visit suggested.`, 1);
  }

  // write: new items open; existing open items refreshed; items that no longer apply are closed
  const owner = (id: string) => RULE_BY_ID[id];
  await db.transaction(async (tx) => {
    for (let i = 0; i < items.length; i += 400) {
      const chunk = items.slice(i, i + 400);
      await tx
        .insert(schema.outreach)
        .values(chunk.map((it) => ({ n1Id: it.n1Id, ruleId: it.ruleId, kind: owner(it.ruleId).kind, ownerProgram: owner(it.ruleId).owner, targetProgram: owner(it.ruleId).target, reason: it.reason, priority: it.priority, suggestedBatchId: it.suggestedBatchId })))
        .onConflictDoUpdate({
          target: [schema.outreach.n1Id, schema.outreach.ruleId],
          set: { reason: sql.raw(`excluded.reason`), priority: sql.raw(`excluded.priority`), suggestedBatchId: sql.raw(`excluded.suggested_batch_id`), updatedAt: sql`now()` },
          setWhere: sql`outreach.status = 'open'`,
        });
    }
    const live = new Set(items.map((it) => `${it.n1Id}|${it.ruleId}`));
    const open = (await tx.execute(sql`SELECT id, n1_id, rule_id, target_program FROM outreach WHERE status = 'open' ${filter}`)).rows as { id: number; n1_id: string; rule_id: string; target_program: string | null }[];
    for (const o of open) {
      if (live.has(`${o.n1_id}|${o.rule_id}`)) continue;
      const enrolledNow = o.target_program && (byN1.get(o.n1_id) ?? []).some((e) => e.program === o.target_program);
      await tx.execute(sql`UPDATE outreach SET status = ${enrolledNow ? "enrolled" : "closed"}, note = ${enrolledNow ? "Enrolled (detected automatically)" : "No longer applies"}, updated_at = now() WHERE id = ${o.id}`);
    }
  });
  return { items: items.length };
}

function camelRow(r: Record<string, unknown>) {
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(r)) o[k.replace(/_([a-z])/g, (_m, c) => c.toUpperCase())] = v instanceof Date && /dob|_on$|as_of/.test(k) ? v.toISOString().slice(0, 10) : v;
  if (o.dob && typeof o.dob !== "string") o.dob = String(o.dob).slice(0, 10);
  return o;
}
