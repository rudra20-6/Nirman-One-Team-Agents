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
