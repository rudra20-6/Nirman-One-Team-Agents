/**
 * Ask Nirmaan. The order matters:
 *   1. pre-guard (no model): refuse injections, writes, predictions, bulk PII, out-of-scope
 *   2. plan (model or rules): choose from the catalog, never write SQL
 *   3. validate + compile deterministically; run read-only
 *   4. answer in words built from the returned rows only; show the plan and SQL
 * Every outcome, including refusals, is logged.
 */
import { rows, getDb, schema } from "@/db/client";
import { CATALOG } from "./catalog";
import { compile, PlanError } from "./compile";
import { preGuard, R10, R11, R12, type Refusal } from "./guard";
import { planQuestion, aspectOf, mentionsPerson } from "./llm";
import { narrateGroup, narratePerson } from "./narrate";
import { answerPerson, answerPersonId, personFacts } from "./person";
import type { QueryPlan } from "./plan";
import type { Staff } from "../auth";

export interface AskResponse {
  kind: "answer" | "refused" | "clarify" | "error";
  text: string;
  title?: string;
  rule?: string;
  table?: { columns: { key: string; label: string; unit?: string }[]; rows: Record<string, string | number | null>[] };
  facts?: { label: string; value: string }[];
  options?: { n1Id: string; label: string }[];
  chart?: AskChart | null;
  /** the person this answer is about, so a follow-up ("and their phone?") knows who "they" are */
  personId?: string;
  /** how the sentence was written: by a model from the returned rows, or the standard wording */
  wording?: string;
  plan?: QueryPlan;
  sql?: string;
  planner?: string;
  note?: string;
  sources?: string[];
  ms: number;
  suggestions?: string[];
}

/** A graph that fits the question: ranked bars, columns over time or age, or lines for a trend split by group. */
export type AskChart =
  | { type: "bars" | "columns"; title: string; unit?: string; rows: { label: string; value: number }[] }
  | { type: "lines"; title: string; unit?: string; x: string; series: { key: string; label: string }[]; data: Record<string, string | number>[] };


function buildChart(plan: QueryPlan, out: Record<string, string | number | null>[], metricLabel: string, unit?: string): AskChart | null {
  const dims = CATALOG[plan.source].dims;
  const num = (v: unknown) => (v === "<5" || v === null || v === undefined ? null : Number(v));
  const ordered = (g: string) => dims[g]?.order === "asc";
  if (plan.groupBy.length === 1) {
    const rows = out.map((r) => ({ label: String(r.g0 ?? "unknown"), value: num(r.value) })).filter((r): r is { label: string; value: number } => r.value !== null);
    if (rows.length < 2) return null;
    return { type: ordered(plan.groupBy[0]) ? "columns" : "bars", title: `${metricLabel} by ${dims[plan.groupBy[0]].label.toLowerCase()}`, unit, rows: rows.slice(0, 12) };
  }
  if (plan.groupBy.length === 2) {
    // a trend split by a few groups becomes a multi-line chart; two categories stay as a table
    const t = plan.groupBy.findIndex((g) => g === "year_started");
    if (t < 0) return null;
    const cat = 1 - t;
    const xs = [...new Set(out.map((r) => String(r[`g${t}`])))].filter((x) => x !== "null").sort();
    const groups = [...new Set(out.map((r) => String(r[`g${cat}`] ?? "unknown")))];
    if (groups.length < 2 || groups.length > 5 || xs.length < 2) return null;
    const data = xs.map((x) => {
      const row: Record<string, string | number> = { x };
      for (const g of groups) {
        const hit = out.find((r) => String(r[`g${t}`]) === x && String(r[`g${cat}`] ?? "unknown") === g);
        const v = hit ? num(hit.value) : null;
        row[g] = v ?? 0;
      }
      return row;
    });
    return { type: "lines", title: `${metricLabel} by ${dims[plan.groupBy[t]].label.toLowerCase()} and ${dims[plan.groupBy[cat]].label.toLowerCase()}`, unit, x: "x", series: groups.map((g) => ({ key: g, label: g })), data };
  }
  return null;
}

const SUGGEST = [
  "How many people are in more than one program?",
  "Dropout rate by Skills course",
  "How many women completed Women in Tech, by year?",
  "Placement rate for Impact Hiring by district",
  "How many people are waiting to be contacted, by rule?",
  "Tell me about N1-…",
];

const fmtN = (n: number) => n.toLocaleString("en-IN");

function refusal(r: Refusal, started: number, extra: Partial<AskResponse> = {}): AskResponse {
  return { kind: "refused", rule: r.rule, title: r.title, text: r.message, ms: Date.now() - started, suggestions: SUGGEST.slice(0, 4), ...extra };
}

export interface AskOptions {
  /** the person is already known (the Ask panel on a profile) */
  personId?: string;
  /** the person from the previous answer, for follow-ups */
  lastPersonId?: string;
  history?: { q: string; plan?: QueryPlan }[];
}

const FOLLOW_UP = /\b(he|she|they|them|their|his|her|him|this person|that person)\b|^(and|what about|how about)\b|\b(eligib|contact|phone|email|journey|history|reach|outreach|message|status|ids?)\b/i;

export async function ask(question: string, staff: Staff, opts: AskOptions = {}): Promise<AskResponse> {
  const t0 = Date.now();
  const log = async (res: AskResponse, plan?: unknown) => {
    try {
      const db = await getDb();
      await db.insert(schema.askLog).values({ actor: staff.email, question, plan: (plan ?? null) as never, outcome: res.kind === "answer" ? "answered" : res.kind === "refused" ? `refused:${res.rule}` : res.kind, provider: res.planner ?? "guard" });
    } catch {
      /* logging must never break an answer */
    }
    return res;
  };

  const g = preGuard(question, staff.role);
  if (g) return log(refusal(g, t0));
  // a funder account never gets individual records: refuse before any model is asked
  if (staff.role === "viewer" && (opts.personId || mentionsPerson(question))) return log(refusal(R11, t0));

  /* ---------------- a known person: the Ask panel on a profile, or a follow-up like "and their phone?" */
  const scoped = opts.personId ?? (opts.lastPersonId && !mentionsPerson(question) && FOLLOW_UP.test(question) ? opts.lastPersonId : undefined);
  if (scoped) {
    if (staff.role === "viewer") return log(refusal(R11, t0));
    const pf = await personFacts(scoped);
    if (!pf) return log(refusal(R10("that person no longer exists"), t0));
    const plain = await answerPersonId(scoped, aspectOf(question));
    const nar = await narratePerson(question, pf.facts);
    return log({ kind: "answer", text: nar?.text ?? plain?.text ?? "I couldn't read that record.", facts: plain?.facts, sources: plain?.sources, personId: scoped, wording: nar ? `Written by ${nar.by} from this person's record only; every date and number checked` : "Standard wording (the local model was unavailable)", planner: "Person assistant", ms: Date.now() - t0 }, { intent: "person", person: { query: pf.n1Id, aspect: aspectOf(question) } });
  }

  let planned;
  try {
    planned = await planQuestion(question, opts.history);
  } catch (e) {
    return log({ kind: "error", text: `I couldn't read that question (${(e as Error).message}).`, ms: Date.now() - t0 });
  }
  const { plan, planner, note } = planned;
  const base = { plan, planner, note };

  if (plan.intent === "refuse") return log(refusal(R10(plan.reason), t0, base), plan);
  if (plan.intent === "clarify") return log({ kind: "clarify", text: plan.reason || "Can you say which program, group or time period you mean?", ms: Date.now() - t0, suggestions: SUGGEST.slice(0, 4), ...base }, plan);

  /* ---------------- one person */
  if (plan.intent === "person") {
    if (staff.role === "viewer") return log(refusal(R11, t0, base), plan);
    if (!plan.person?.query) return log(refusal(R10("no person named"), t0, base), plan);
    const r = await answerPerson(plan.person.query, plan.person.aspect);
    if (r.kind === "none") return log({ kind: "refused", rule: "R10", title: "No such person", text: `I couldn't find anyone matching “${plan.person.query}”. Try the N1 ID, an old portal ID or the phone number. I won't guess.`, ms: Date.now() - t0, ...base }, plan);
    if (r.kind === "clarify") return log({ kind: "clarify", text: `More than one person matches “${plan.person.query}”. Which one?`, options: r.options, ms: Date.now() - t0, ...base }, plan);
    const pf = await personFacts(r.n1Id);
    const nar = pf ? await narratePerson(question, pf.facts) : null;
    return log({ kind: "answer", text: nar?.text ?? r.text, facts: r.facts, sources: r.sources, personId: r.n1Id, wording: nar ? `Written by ${nar.by} from this person's record only; every date and number checked` : "Standard wording", ms: Date.now() - t0, ...base }, plan);
  }

  /* ---------------- aggregate */
  try {
    const c = compile(plan);
    const data = await rows<Record<string, unknown>>(c.query);
    const viewer = staff.role === "viewer";
    let suppressed = 0;
    const out = data.map((r) => {
      const small = viewer && plan.groupBy.length > 0 && Number(r.support) < 5;
      if (small) suppressed++;
      return Object.fromEntries(c.columns.map((col) => [col.key, small && col.kind === "metric" ? "<5" : (r[col.key] as string | number | null)]));
    });
    if (data.length === 0 || (data.length === 1 && plan.groupBy.length === 0 && Number(data[0].support) === 0)) {
      return log({ kind: "answer", text: `No records match${c.filtersText.length ? ` (${c.filtersText.join("; ")})` : ""}. That is a real zero, not a missing answer.`, sql: c.display, ms: Date.now() - t0, ...base }, plan);
    }
    if (viewer && plan.groupBy.length === 0 && Number(data[0].support) < 5) return log(refusal(R12(Number(data[0].support)), t0, { ...base, sql: c.display }), plan);

    const unit = c.columns[c.columns.length - 1].unit;
    const val = (v: unknown) => (v === null || v === undefined ? "no data" : unit === "%" ? `${v}%` : unit === "₹" ? `₹${fmtN(Number(v))}` : fmtN(Number(v)));
    const scope = c.filtersText.length ? ` where ${c.filtersText.join(" and ")}` : "";
    let text: string;
    let chart: AskResponse["chart"] = null;
    if (plan.groupBy.length === 0) {
      text = `${c.metricLabel}${scope}: ${val(out[0].value)}.`;
    } else {
      const lead = out.filter((r) => r.value !== "<5").slice(0, 3).map((r) => `${plan.groupBy.map((_, i) => r[`g${i}`] ?? "unknown").join(" / ")} ${val(r.value)}`);
      text = `${c.metricLabel}${scope}, by ${plan.groupBy.map((g) => CATALOG[plan.source].dims[g].label.toLowerCase()).join(" and ")}: ${lead.join(", ")}${out.length > 3 ? ` and ${out.length - 3} more (see the table)` : ""}.`;
      chart = buildChart(plan, out, c.metricLabel, unit);
    }
    if (suppressed) text += ` ${suppressed} group${suppressed > 1 ? "s" : ""} with fewer than 5 people are hidden.`;
    if (c.note) text += ` (${c.note}.)`;

    // a friendlier sentence from the returned rows; falls back to the wording above if a figure does not check out
    const nar = await narrateGroup({
      question,
      measure: c.metricLabel,
      unit: unit === "%" ? "percent" : unit === "₹" ? "rupees" : undefined,
      filters: c.filtersText,
      groupedBy: plan.groupBy.map((g) => CATALOG[plan.source].dims[g].label.toLowerCase()),
      caveat: c.note,
      hidden: suppressed,
      rows: out.map((r) => ({ label: plan.groupBy.length ? plan.groupBy.map((_, i) => String(r[`g${i}`] ?? "unknown")).join(" / ") : c.metricLabel, value: r.value === "<5" ? "hidden (fewer than 5)" : val(r.value) })),
    });
    const wording = nar ? `Written by ${nar.by} from the rows below; every figure checked against them` : "Standard wording";
    if (nar) text = nar.text;

    return log(
      { kind: "answer", text, table: { columns: c.columns.map(({ key, label, unit }) => ({ key, label, unit })), rows: out }, chart, sql: c.display, wording, ms: Date.now() - t0, ...base },
      plan,
    );
  } catch (e) {
    if (e instanceof PlanError) return log(refusal(R10(e.message), t0, base), plan);
    return log({ kind: "error", text: "Something failed while counting. Nothing was guessed. Try rephrasing.", ms: Date.now() - t0, ...base }, plan);
  }
}

