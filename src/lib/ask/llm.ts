/**
 * Turns a question into a QueryPlan. Three planners, same output shape:
 *  - Gemini (API) for cluster-wide questions, when GEMINI_API_KEY is set
 *  - Ollama (local, e.g. qwen2.5:3b, or a larger Qwen/Gemma) for anything that mentions a person, and as the offline option
 *  - a rule-based planner that needs no model at all (always available, also the safety net)
 * Personal details never go to an API model: a question that names a person or an ID is planned locally.
 * The planner only chooses from the catalog. It never writes SQL, and it never sees any data.
 */
import { DISTRICT_PARENT } from "../normalize";
import { FIELD_DOC } from "./catalog";
import { PLAN_JSON_SCHEMA, QueryPlan, ASPECTS } from "./plan";

export interface Planned {
  plan: QueryPlan;
  planner: string;
  note?: string;
}

const PERSON_RE = /\bN1[\s-]?[0-9A-Z]{4}[\s-]?[0-9A-Z]{4}\b|\b(SAP|SHK|NSK|IHJS|IH|ENR|VHL|UPL)[-/][A-Z0-9/-]{4,}\b|\b[6-9]\d{9}\b|\b([Aa]bout|of|for|[Ii]s|[Hh]as|[Dd]id|[Dd]oes|[Ss]tatus of|[Pp]rofile of|[Tt]ell me about)\s+(?![Ww]omen|[Ss]kill|[Ii]mpact|[Ss]chool|[Hh]iring|[Pp]rogram|[Tt]he\b|[Aa]ll\b|[Aa]ny\b|[Hh]ow\b|[Ww]hat\b|[Ww]hich\b|[Tt]ally|[Rr]etail|[Ee]lectric|[Bb]eauty|[Dd]ata\b|[Ww]eb\b|[Ss]oft\b)[A-Z][a-z]+(\s+[A-Z][a-z.]+){0,3}/;
export const mentionsPerson = (q: string) => PERSON_RE.test(q);

const SYSTEM = `You convert a question about Nirmaan's beneficiary registry into a JSON query plan. You do not answer questions and you never write SQL.
Pick only from this catalog:
${FIELD_DOC}
Rules:
- intent "aggregate": counts or rates over groups. Choose source, metric, groupBy (max 2), filters.
- intent "person": the question is about ONE named person or ID. Set person.query to the name or ID exactly as written and person.aspect to one of: ${ASPECTS.join(", ")}.
- intent "refuse": the question needs data that is not in the catalog (marks, religion, income, opinions), asks for predictions, causes, rankings of individuals, contact lists, changing data, or is unrelated to the registry. Put a short reason.
- intent "clarify": the question is too vague to plan. Put what you need to know in reason.
- Years use filter field year_started. Women = gender F. Use "completion_rate" / "dropout_rate" / "placement_rate" only when a rate or percentage is asked for; otherwise "people" (each person once) or "enrolments".
- Never invent fields, values or numbers. If unsure, refuse or clarify.`;

/** The configured model first, then a stable fallback (set GEMINI_FALLBACK_MODEL to change or empty to disable). */
export function geminiModels(): string[] {
  const first = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
  const fb = process.env.GEMINI_FALLBACK_MODEL ?? "gemini-3.5-flash-lite";
  return fb && fb !== first ? [first, fb] : [first];
}

export type History = { q: string; plan?: unknown }[];
const withHistory = (question: string, h?: History) =>
  h && h.length ? `Earlier in this conversation (the new question may be a follow-up such as "and for women?" or "what about last year"; reuse the earlier plan and change only what the new question changes):\n${h.slice(-3).map((x, i) => `${i + 1}. Q: ${x.q}${x.plan ? ` -> plan ${JSON.stringify(x.plan)}` : ""}`).join("\n")}\n\nNEW QUESTION: ${question}` : question;

/** Which part of a person's record the question is about. */
export function aspectOf(t: string): (typeof ASPECTS)[number] {
  t = t.toLowerCase();
  return /eligib/.test(t) ? "eligibility" : /phone|mobile|contact|email/.test(t) ? "contact" : /journey|history|timeline/.test(t) ? "journey" : /reach|outreach|follow/.test(t) ? "outreach" : /message|contacted|sms/.test(t) ? "messages" : /\bids?\b|portal id/.test(t) ? "ids" : /status|doing|now|current/.test(t) ? "status" : "summary";
}

async function gemini(question: string, history?: History): Promise<QueryPlan> {
  const { GoogleGenAI } = await import("@google/genai");
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  // The preview model is sometimes overloaded (503). Try it, then a stable fallback, each with a short limit; after that the caller uses the built-in planner.
  let lastErr: unknown;
  for (const model of geminiModels()) {
    try {
      const r = await Promise.race([
        ai.models.generateContent({ model, contents: withHistory(question, history), config: { systemInstruction: SYSTEM, responseMimeType: "application/json", responseJsonSchema: PLAN_JSON_SCHEMA, temperature: 0 } }),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error(`${model} took longer than 7 s`)), 7000)),
      ]);
      return QueryPlan.parse(JSON.parse(r.text ?? "{}"));
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}


async function ollama(question: string, history?: History): Promise<QueryPlan> {
  const r = await fetch(`${process.env.OLLAMA_URL || "http://localhost:11434"}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    signal: AbortSignal.timeout(25000),
    body: JSON.stringify({
      model: process.env.OLLAMA_MODEL || "qwen2.5:3b",
      stream: false,
      think: false,
      format: PLAN_JSON_SCHEMA,
      options: { temperature: 0, num_ctx: 4096 },
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: withHistory(question, history) },
      ],
    }),
  });
  if (!r.ok) throw new Error(`Ollama answered ${r.status}`);
  const j = (await r.json()) as { message?: { content?: string } };
  return QueryPlan.parse(JSON.parse(j.message?.content ?? "{}"));
}

/* ------------------------------------------------------------------ rule-based planner */

const DISTRICTS = new Set([...Object.keys(DISTRICT_PARENT), ...Object.values(DISTRICT_PARENT)]);
const COURSES: [RegExp, string][] = [
  [/\bcrm\b|customer relationship/i, "Customer Relationship"],
  [/\bretail\b/i, "Retail Sales"],
  [/data entry/i, "Data Entry"],
  [/\btally\b|\bgst\b/i, "Tally"],
  [/electrician/i, "Electrician"],
  [/beauty|wellness/i, "Beauty"],
  [/field technician|\bac\b|refrigeration/i, "Field Technician"],
  [/spoken english|workplace readiness/i, "Spoken English"],
  [/web development|\bweb dev\b/i, "Web Development"],
  [/\bites\b/i, "ITeS"],
  [/soft skills/i, "Soft Skills"],
];
const GROUPS: [RegExp, string][] = [
  [/program(me)?s?\b/, "program"],
  [/course|trade/, "course"],
  [/cent(re|er)s?|sites?/, "centre"],
  [/district/, "district"],
  [/gender|sex/, "gender"],
  [/year|annual/, "year_started"],
  [/batch(es)?/, "batch"],
  [/age/, "age_band"],
  [/education|qualification/, "education"],
  [/status/, "status"],
  [/rule/, "rule"],
  [/team/, "team"],
];

/** Every word the rule-based planner understands or may safely ignore. */
const KNOWN = new Set(
  `how many much are is the in a an of by per each for with and or to be were was have has had did does do number total count average avg rate percentage percent share list show give me what which who where when from since after during across wise broken down split grouped
   people person persons students student beneficiary beneficiaries candidates candidate trainees learners women woman female girl girls men man male boy boys
   enrolled enrolment enrolments enrollment enrollments completed complete completion certified dropped dropout dropouts drop out placed placement placements
   program programs programme programmes course courses centre centres center centers site sites district districts gender year years batch batches age group groups education qualification status rule rules team teams
   waiting contacted contact reach followup follow up skills skill school schools hiring impact women tech wit job jobs seeker seekers jobseekers salary salaries attendance left quit
   more than one two three four five six seven eight nine ten multiple several both any all no not never active ongoing currently running progress there our us we their them it its that this these those at on as into over under between top compare comparison distribution breakdown overall whole entire now today current till date new old unique distinct
   items item first second third last lowest highest low high most least best per cent`.split(/\s+/),
);

function rules(q: string): QueryPlan {
  const t = q.toLowerCase();
  const base = (p: Partial<QueryPlan>): QueryPlan => QueryPlan.parse({ intent: "aggregate", ...p });

  if (mentionsPerson(q) || /\b(tell me about|profile of|status of)\b/i.test(q)) {
    const id = q.match(/\bN1[\s-]?[0-9A-Z]{4}[\s-]?[0-9A-Z]{4}\b|\b(SAP|SHK|NSK|IHJS|IH|ENR|VHL|UPL)[-/][A-Z0-9/-]{4,}\b|\b[6-9]\d{9}\b/)?.[0];
    const name = q.match(/(?:[Aa]bout|of|for|[Ii]s|[Hh]as|[Dd]id|[Dd]oes)\s+((?!Women\b|Skills?\b|Impact\b|School\b|Hiring\b)[A-Z][a-z]+(?:\s+[A-Z][a-z.]+){0,3})/)?.[1];
    const aspect = /eligib/.test(t) ? "eligibility" : /phone|mobile|contact|email/.test(t) ? "contact" : /journey|history|timeline/.test(t) ? "journey" : /reach|outreach|follow/.test(t) ? "outreach" : /message|contacted|sms/.test(t) ? "messages" : /\bids?\b|portal id/.test(t) ? "ids" : /status|doing|now|current/.test(t) ? "status" : "summary";
    const query = id ?? name;
    if (query) return base({ intent: "person", person: { query, aspect } });
  }

  const f: QueryPlan["filters"] = [];
  let source: QueryPlan["source"] = "enrolments";
  let metric = "people";
  const groupBy: string[] = [];

  const prog = /women in tech|\bwit\b/.test(t) ? "WIT" : /impact hiring|job ?seeker|placement|placed|hiring/.test(t) ? "HIRING" : /skill/.test(t) ? "SKILLS" : /school/.test(t) ? "SCHOOL" : null;
  if (prog) f.push({ field: "program", op: "eq", value: prog });

  const dropRate = /drop-?out rate|dropout %|attrition/.test(t);
  if (/completion rate|completion %|pass rate/.test(t)) metric = "completion_rate";
  else if (dropRate) metric = "dropout_rate";
  else if (/placement rate|placed %|% placed/.test(t)) metric = "placement_rate";
  else if (/attendance/.test(t)) metric = "avg_attendance";
  else if (/salary|salaries|\bctc\b|\bpay\b/.test(t)) metric = "avg_salary";
  else if (/enrolments?|enrollments?/.test(t) && !/people|persons|students|beneficiar/.test(t)) metric = "enrolments";

  if (/reach ?out|to (be )?contact|waiting for (a )?(call|contact)|follow[- ]?up/.test(t)) {
    source = "outreach";
    metric = /items/.test(t) ? "items" : "people";
    f.length = 0;
  }
  if (/(two or more|2 or more|more than one|multiple|several|both) programs?|in (two|2|multiple) programs/.test(t)) {
    source = "people";
    metric = "multi_program_people";
    f.length = 0;
  } else if (/no enrol?lment|never enrol?led|not (enrolled|in any)/.test(t)) {
    source = "people";
    metric = "no_enrolment_people";
    f.length = 0;
  }

  if (!dropRate && source === "enrolments") {
    if (/drop(ped)?[- ]?out|dropped|dropouts/.test(t)) f.push({ field: "status", op: "eq", value: "dropped" });
    else if (/left (the |their )?job|quit/.test(t)) f.push({ field: "status", op: "eq", value: "left_job" });
    else if (/\bplaced\b|got (a )?job/.test(t) && prog !== "SKILLS") f.push({ field: "status", op: "in", value: "placed,left_job" });
    else if (/complet(ed|ion)|certified|graduated from/.test(t) && metric !== "completion_rate") f.push({ field: "status", op: "in", value: "completed,placed" });
    else if (/ongoing|currently|running|in progress|active/.test(t)) f.push({ field: "status", op: "in", value: "active,applied" });
  }

  if (/\b(women|woman|female|girls?)\b/.test(t)) f.push({ field: "gender", op: "eq", value: "F" });
  else if (/\b(men|male|boys?)\b/.test(t) && !/women/.test(t)) f.push({ field: "gender", op: "eq", value: "M" });

  const yr = t.match(/\b(?:in|during|of|for)\s+(20[12]\d)\b/);
  const since = t.match(/\b(?:since|from|after)\s+(20[12]\d)\b/);
  if (source === "enrolments") {
    if (yr) f.push({ field: "year_started", op: "eq", value: yr[1] });
    else if (since) f.push({ field: "year_started", op: "gte", value: since[1] });
  }

  for (const [re, v] of COURSES) if (re.test(t) && source === "enrolments") f.push({ field: "course", op: "eq", value: v });

  const words = t.replace(/[^a-z\- ]/g, " ").split(/\s+/);
  for (let i = 0; i < words.length; i++) {
    for (const n of [2, 1]) {
      const cand = words.slice(i, i + n).join(" ");
      if (cand.length > 3 && DISTRICTS.has(cand) && !f.some((x) => x.field === "district")) f.push({ field: "district", op: "eq", value: cand });
    }
  }

  const by = t.match(/\b(?:by|per|each|across|wise|broken down by|split by|grouped by)\s+(?:the\s+)?([a-z ]{3,40})/);
  if (by) {
    for (const [re, g] of GROUPS) {
      if (re.test(by[1]) && !groupBy.includes(g)) {
        const dimOk = source !== "outreach" || ["rule", "team", "gender", "district"].includes(g);
        const peopleOk = source !== "people" || ["gender", "district", "education", "age_band"].includes(g);
        if (dimOk && peopleOk && !f.some((x) => x.field === g && x.op === "eq")) groupBy.push(g);
      }
    }
  }
  if (source === "outreach" && !groupBy.length && /rule|type|reason/.test(t)) groupBy.push("rule");
  if (/\bwhich (program|course|centre|center|district)\b/.test(t) && !groupBy.length) groupBy.push(/program/.test(t) ? "program" : /course/.test(t) ? "course" : /district/.test(t) ? "district" : "centre");
  const key = f.filter((x) => x.field === "program" && x.op === "eq").length;
  if (/by program/.test(t) && key) f.splice(f.findIndex((x) => x.field === "program"), 1);

  // Any word I cannot account for means the question asks for something outside the catalog: refuse instead of guessing.
  let rest = t;
  for (const [re] of COURSES) rest = rest.replace(new RegExp(re.source, "gi"), " ");
  const leftover = [...new Set(rest.replace(/[^a-z\- ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !KNOWN.has(w) && !DISTRICTS.has(w) && !KNOWN.has(w.replace(/(e?s|ed|ing)$/, ""))))];
  if (leftover.length) return base({ intent: "refuse", reason: `I don't have anything called “${leftover.slice(0, 3).join("”, “")}”` });

  const asks = /how many|count|total|number of|rate|average|avg|percentage|share|breakdown|distribution|list|show|which|what/.test(t);
  const recognised = !!(f.length || groupBy.length || metric !== "people" || source !== "enrolments" || /people|persons|students|beneficiar|enrolments?|enrollments?|candidates|trainees|learners/.test(t));
  if (!asks || !recognised) return base({ intent: "refuse", reason: "not a question I can map onto the registry" });
  return base({ intent: "aggregate", source, metric, groupBy: groupBy.slice(0, 2), filters: f, limit: groupBy.includes("year_started") ? 30 : 15 });
}

/* ------------------------------------------------------------------ entry */

export async function planQuestion(question: string, history?: History): Promise<Planned> {
  const provider = (process.env.LLM_PROVIDER || "gemini").toLowerCase();
  const personal = mentionsPerson(question);
  const attempts: string[] = [];

  const order: ("gemini" | "ollama")[] = personal ? ["ollama"] : provider === "ollama" ? ["ollama"] : ["gemini"];
  for (const p of order) {
    if (p === "gemini" && (!process.env.GEMINI_API_KEY || provider === "none")) continue;
    if (p === "ollama" && provider === "none") continue;
    try {
      const plan = p === "gemini" ? await gemini(question, history) : await ollama(question, history);
      return { plan, planner: p === "gemini" ? `Gemini (${process.env.GEMINI_MODEL || "gemini-3.1-flash-lite"})` : `Ollama (${process.env.OLLAMA_MODEL || "qwen2.5:3b"}, local)` };
    } catch (e) {
      attempts.push(`${p}: ${(e as Error).message.slice(0, 80)}`);
    }
  }
  const note = personal ? "Questions that name a person are planned on this machine and never sent to an external model." : attempts.length ? `Model unavailable (${attempts.join("; ")}), used built-in rules.` : undefined;
  return { plan: rules(question), planner: "Built-in rules", note };
}
