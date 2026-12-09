/** Answers about one person. Every sentence is built from that person's own record; nothing is generated freely. */
import { getPerson, type PersonBundle } from "../person";
import { search, type PersonHit } from "../search";
import { ageOn, districtLabel } from "../normalize";
import { EDUCATION_LABEL, ENROLLMENT_STATUS_LABEL, programName, type ProgramCode } from "../programs";
import { RULE_BY_ID } from "../outreach-rules";
import type { ASPECTS } from "./plan";

type Aspect = (typeof ASPECTS)[number];

export type PersonOutcome =
  | { kind: "answer"; n1Id: string; text: string; facts: { label: string; value: string }[]; sources: string[] }
  | { kind: "clarify"; options: { n1Id: string; label: string }[] }
  | { kind: "none" };

export async function resolvePerson(query: string): Promise<{ hits: PersonHit[] }> {
  const hits = (await search(query, 8)).filter((h): h is PersonHit => h.type === "person");
  return { hits };
}

const label = (h: PersonHit) => `${h.name} · ${[h.gender, h.dob ? `born ${h.dob.slice(0, 4)}` : null, districtLabel(h.district)].filter(Boolean).join(" · ")} · ${h.n1Id}`;

export async function answerPerson(query: string, aspect: Aspect): Promise<PersonOutcome> {
  const { hits } = await resolvePerson(query);
  if (hits.length === 0) return { kind: "none" };
  const top = hits[0];
  const strong = top.score >= 90;
  const ambiguous = !strong && hits.length > 1 && hits[1].score >= top.score - 5;
  if (ambiguous || (!strong && hits.length > 1 && hits.filter((h) => h.score >= top.score - 15).length > 1)) {
    return { kind: "clarify", options: hits.slice(0, 6).map((h) => ({ n1Id: h.n1Id, label: label(h) })) };
  }
  const b = await getPerson(top.n1Id);
  if (!b) return { kind: "none" };
  return describe(b, aspect);
}

function describe(b: PersonBundle, aspect: Aspect): PersonOutcome {
  const p = b.person;
  const age = ageOn(p.dob);
  const who = `${p.fullName} (${p.n1Id})`;
  const facts: { label: string; value: string }[] = [];
  const sources = [`persons ${p.n1Id}`];
  let text = "";

  const enrol = b.enrollments.map((e) => {
    const where = e.site_name ?? (e.details.employer as string) ?? (e.details.school as string) ?? "";
    return `${programName(e.program)}: ${ENROLLMENT_STATUS_LABEL[e.status] ?? e.status}${e.course ? `, ${e.course}` : e.details.class ? `, Class ${e.details.class}` : ""}${where ? ` at ${where}` : ""} (${e.started_on ?? "?"} to ${e.ended_on ?? "now"})`;
  });

  switch (aspect) {
    case "contact":
      text = `${who}: mobile ${p.phone ?? "not recorded"}${p.email ? `, email ${p.email}` : ", no email recorded"}${p.guardianPhone ? `, guardian ${p.guardianName ?? ""} ${p.guardianPhone}` : ""}. Contact details are as of ${p.contactAsOf ?? "an unknown date"}.`;
      sources.push("source_records");
      break;
    case "eligibility": {
      const parts = (Object.entries(b.eligibility) as [ProgramCode, PersonBundle["eligibility"][ProgramCode]][]).map(([code, r]) => {
        const fails = r.checks.filter((c) => c.status !== "pass").map((c) => `${c.label}: ${c.detail}`);
        return `${programName(code)}: ${r.verdict === "eligible" ? "eligible" : r.verdict === "needs_info" ? "needs info" : "not eligible"}${fails.length ? ` (${fails.join("; ")})` : ""}`;
      });
      text = `${who} against each program's current rules: ${parts.join(". ")}.`;
      sources.push("programs.eligibility");
      break;
    }
    case "journey": {
      const ev = b.events.map((e) => `${e.occurred_on} ${e.title}`);
      text = ev.length ? `${who} journey: ${ev.slice(-12).join("; ")}${ev.length > 12 ? ` (latest 12 of ${ev.length} events)` : ""}.` : `${who} has no recorded events.`;
      sources.push("events");
      break;
    }
    case "outreach": {
      const open = b.outreach.filter((o) => o.status === "open");
      text = open.length ? `${who} is on the reach-out list: ${open.map((o) => `${RULE_BY_ID[o.rule_id]?.title ?? o.rule_id} (${o.reason})`).join(" ")}` : `${who} has no open reach-out suggestions.`;
      sources.push("outreach");
      break;
    }
    case "messages":
      text = b.messages.length ? `${who} has received ${b.messages.length} message(s). Latest: ${b.messages[0].channel} on ${new Date(b.messages[0].created_at).toLocaleDateString("en-IN")} by ${b.messages[0].sent_by} (${b.messages[0].status}).` : `Nobody has messaged ${who} from the platform.`;
      sources.push("messages");
      break;
    case "ids":
      text = `${who} appears under ${b.sources.length} portal record(s): ${b.sources.map((s) => `${programName(s.portal)} ${s.portal_record_id}`).join(", ")}.`;
      sources.push("source_records");
      break;
    default:
      text = `${who} is ${age !== null ? `${age} years old` : "of unknown age"}${p.gender ? `, ${p.gender === "F" ? "female" : p.gender === "M" ? "male" : "other"}` : ""}, from ${districtLabel(p.district) || "an unknown district"}. Education: ${p.educationLevel ? EDUCATION_LABEL[p.educationLevel] : "not recorded"}${p.degree ? ` (${p.degree}${p.passoutYear ? `, ${p.passoutYear}` : ""})` : ""}. ${enrol.length ? `Programs: ${enrol.join("; ")}.` : "Not enrolled in any program."}${b.outreach.some((o) => o.status === "open") ? ` Open reach-out: ${b.outreach.filter((o) => o.status === "open").map((o) => RULE_BY_ID[o.rule_id]?.title).join(", ")}.` : ""}`;
      sources.push("enrollments", "outreach");
  }
  facts.push({ label: "N1 ID", value: p.n1Id }, { label: "Programs", value: [...new Set(b.enrollments.map((e) => programName(e.program)))].join(", ") || "none" }, { label: "Records joined", value: String(b.sources.length) });
  return { kind: "answer", n1Id: p.n1Id, text, facts, sources };
}

/** Everything the record holds about one person, as plain lines. The only thing a model is allowed to talk about. */
export function factsText(b: PersonBundle): string {
  const p = b.person;
  const age = ageOn(p.dob);
  const L: string[] = [];
  L.push(`Name: ${p.fullName}. N1 ID: ${p.n1Id}.`);
  L.push(`Gender: ${p.gender === "F" ? "female" : p.gender === "M" ? "male" : "other / not recorded"}. Age: ${age ?? "unknown"}. District: ${districtLabel(p.district) || "unknown"}.`);
  L.push(`Education: ${p.educationLevel ? EDUCATION_LABEL[p.educationLevel] : "not recorded"}${p.degree ? `, ${p.degree}` : ""}${p.passoutYear ? `, passed out ${p.passoutYear}` : ""}.`);
  L.push(`Contact: mobile ${p.phone ?? "not recorded"}; email ${p.email ?? "not recorded"}; guardian ${p.guardianName ?? "not recorded"}.`);
  L.push(`Consent to be contacted about other programs: ${p.consentReferral ? "yes" : "no"}.`);
  for (const e of b.enrollments) {
    const where = e.site_name ?? (e.details.employer as string) ?? (e.details.school as string) ?? "";
    const d = e.details as Record<string, unknown>;
    const extra = [d.attendancePct != null ? `attendance ${d.attendancePct}%` : "", d.certified === true ? "certified" : "", d.dropoutReason ? `dropout reason: ${d.dropoutReason}` : "", d.role ? `role: ${d.role}` : "", d.monthlySalary ? `salary ${d.monthlySalary} per month` : ""].filter(Boolean).join(", ");
    L.push(`Enrolment: ${programName(e.program)}, ${ENROLLMENT_STATUS_LABEL[e.status] ?? e.status}${e.course ? `, ${e.course}` : e.details.class ? `, Class ${e.details.class}` : ""}${where ? ` at ${where}` : ""}, from ${e.started_on ?? "unknown"} to ${e.ended_on ?? "now"}${extra ? ` (${extra})` : ""}.`);
  }
  for (const e of b.events.slice(-14)) L.push(`Event ${e.occurred_on}: ${e.title}.`);
  for (const [code, r] of Object.entries(b.eligibility) as [ProgramCode, PersonBundle["eligibility"][ProgramCode]][]) {
    const fails = r.checks.filter((c) => c.status !== "pass").map((c) => `${c.label}: ${c.detail}`);
    L.push(`Eligibility for ${programName(code)}: ${r.verdict === "eligible" ? "eligible" : r.verdict === "needs_info" ? "needs more information" : "not eligible"}${fails.length ? ` (${fails.join("; ")})` : ""}.`);
  }
  for (const o of b.outreach.filter((x) => x.status === "open")) L.push(`Reach-out suggestion (${RULE_BY_ID[o.rule_id]?.title ?? o.rule_id}): ${o.reason}`);
  L.push(`Messages sent from the platform: ${b.messages.length}.`);
  L.push(`Portal records: ${b.sources.map((x) => `${programName(x.portal)} ${x.portal_record_id}`).join(", ") || "none"}.`);
  return L.join("\n");
}

/** Answer by exact N1 ID (used by the Ask panel on a profile, where the person is already known). */
export async function answerPersonId(n1Id: string, aspect: Aspect): Promise<(PersonOutcome & { kind: "answer" }) | null> {
  const b = await getPerson(n1Id);
  if (!b) return null;
  return describe(b, aspect) as PersonOutcome & { kind: "answer" };
}

export async function personFacts(n1Id: string) {
  const b = await getPerson(n1Id);
  if (!b) return null;
  return { facts: factsText(b), first: b.person.fullName.split(" ").find((w) => w.length > 1 && !w.endsWith(".")) ?? b.person.fullName, name: b.person.fullName, n1Id: b.person.n1Id };
}
