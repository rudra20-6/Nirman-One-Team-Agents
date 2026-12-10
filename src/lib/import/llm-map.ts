/**
 * Drafting an adapter for a file we have never seen.
 *
 * A language model reads the column headings plus a masked profile of each column and proposes (a) which of our standard
 * fields each column holds and (b) what the status words in the file mean. That draft is plain data. The importer applies it,
 * and a person reviews it on the preview before anything is saved. The model never writes or runs code.
 *
 * Privacy: the model never sees personal values. For each column it gets the heading, the SHAPE of a few values with letters
 * and digits masked ("12 Apr 2002" becomes "99 Aaa 9999"), and the distinct values only for short vocabulary columns such as
 * a status or a trade (12 distinct values or fewer).
 */
import { CANONICAL_FIELDS } from "./types";
import { suggestMapping } from "./map";
import { geminiModels } from "../ask/llm";
import { looksLikeN1Id } from "../n1id";

export interface Draft {
  mapping: Record<string, string>;
  statusValues: Record<string, string>;
  notes: string;
  by: string;
}

const STATUSES = ["applied", "active", "completed", "dropped"] as const;
const FIELDS = CANONICAL_FIELDS.filter((f) => f.key !== "program");

const mask = (v: string) => v.replace(/[A-Z]/g, "A").replace(/[a-z]/g, "a").replace(/\d/g, "9").slice(0, 28);

/** What the model is allowed to see about each column. */
export function profileColumns(headers: string[], rows: Record<string, unknown>[]) {
  const sample = rows.slice(0, 300);
  return headers.map((h) => {
    const vals = sample.map((r) => String(r[h] ?? "").trim()).filter(Boolean);
    const distinct = [...new Set(vals)];
    const vocab = distinct.length > 0 && distinct.length <= 12 && distinct.every((v) => v.length <= 30);
    return {
      column: h,
      filled: `${vals.length} of ${sample.length}`,
      shapes: [...new Set(vals.slice(0, 40).map(mask))].slice(0, 4),
      ...(vocab ? { values: distinct } : {}),
    };
  });
}

const SYSTEM = `You help load a spreadsheet from an outside organisation into a beneficiary registry.
Match each column of the spreadsheet to one of these standard fields, or leave it out. Use only the column headings and the masked value shapes you are given.
Standard fields:
${FIELDS.map((f) => `- ${f.key}: ${f.label}`).join("\n")}
Rules:
- A column can be used for at most one field, and a field for at most one column. Leave out columns that match nothing.
- "district" is for a district or hometown column when no separate district column exists. "guardianName" is a father's, mother's or guardian's name.
- "portalRecordId" is the organisation's own serial or code for the row.
- For a status column, also say what each distinct status word means: one of applied, active, completed, dropped.
- Put a one-sentence note in "notes" about anything the person should double check.`;

const SCHEMA = {
  type: "object",
  properties: {
    columns: { type: "array", items: { type: "object", properties: { field: { type: "string" }, column: { type: "string" } }, required: ["field", "column"] } },
    statusValues: { type: "array", items: { type: "object", properties: { value: { type: "string" }, meaning: { type: "string", enum: [...STATUSES] } }, required: ["value", "meaning"] } },
    notes: { type: "string" },
  },
  required: ["columns"],
} as const;

interface Raw {
  columns?: { field: string; column: string }[];
  statusValues?: { value: string; meaning: string }[];
  notes?: string;
}

async function viaGemini(user: string): Promise<Raw> {
  const { GoogleGenAI } = await import("@google/genai");
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  let last: unknown;
  for (const model of geminiModels()) {
    try {
      const r = await Promise.race([
        ai.models.generateContent({ model, contents: user, config: { systemInstruction: SYSTEM, responseMimeType: "application/json", responseJsonSchema: SCHEMA, temperature: 0 } }),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error(`${model} took longer than 9 s`)), 9000)),
      ]);
      return JSON.parse(r.text ?? "{}") as Raw;
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

async function viaOllama(user: string): Promise<Raw> {
  const r = await fetch(`${process.env.OLLAMA_URL || "http://localhost:11434"}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    signal: AbortSignal.timeout(30000),
    body: JSON.stringify({
      model: process.env.OLLAMA_MODEL || "qwen2.5:3b",
      stream: false,
      think: false,
      keep_alive: "30m",
      format: SCHEMA,
      options: { temperature: 0, num_ctx: 4096 },
      messages: [{ role: "system", content: SYSTEM }, { role: "user", content: user }],
    }),
  });
  if (!r.ok) throw new Error(`Ollama answered ${r.status}`);
  const j = (await r.json()) as { message?: { content?: string } };
  return JSON.parse(j.message?.content ?? "{}") as Raw;
}

/** Common status words in a registry file, for when the model gives none (or none is available). */
export function guessStatus(word: string): string {
  const w = word.trim().toLowerCase();
  if (/^(pass|complet|graduat|finish|certif|done|placed|success)/.test(w)) return "completed";
  if (/^(drop|left|quit|discontinu|withdr|abandon|fail|absent|expel)/.test(w)) return "dropped";
  if (/^(ongoing|on-?going|active|running|current|in progress|studying|enrolled)/.test(w)) return "active";
  return "applied";
}

/** Fixes a model sometimes gets wrong, and status words for the file's own vocabulary. */
function tidy(mapping: Record<string, string>, statusValues: Record<string, string>, rows: Record<string, unknown>[]) {
  // a column is only "N1 ID" if its values look like N1 IDs; otherwise it is the organisation's own code
  if (mapping.n1Id) {
    const vals = rows.slice(0, 50).map((r) => String(r[mapping.n1Id] ?? "")).filter(Boolean);
    if (!vals.length || !vals.every((v) => looksLikeN1Id(v))) {
      if (!mapping.portalRecordId) mapping.portalRecordId = mapping.n1Id;
      delete mapping.n1Id;
    }
  }
  if (mapping.status) {
    const words = [...new Set(rows.slice(0, 500).map((r) => String(r[mapping.status] ?? "").trim()).filter(Boolean))].slice(0, 20);
    for (const w of words) if (!statusValues[w.toLowerCase()]) statusValues[w.toLowerCase()] = guessStatus(w);
  }
}

/** Heuristic guess first, then the model's draft on top. Always returns something usable. */
export async function draftAdapter(headers: string[], rows: Record<string, unknown>[]): Promise<Draft> {
  const base = suggestMapping(headers);
  const provider = (process.env.LLM_PROVIDER || "gemini").toLowerCase();
  if (provider === "none") {
    const sv: Record<string, string> = {};
    tidy(base, sv, rows);
    return { mapping: base, statusValues: sv, notes: "", by: "Column names only (no model configured)" };
  }

  const user = `Spreadsheet columns (headings and masked value shapes):\n${JSON.stringify(profileColumns(headers, rows), null, 1)}`;
  const order: ("gemini" | "ollama")[] = provider === "ollama" ? ["ollama"] : process.env.GEMINI_API_KEY ? ["gemini", "ollama"] : ["ollama"];
  for (const p of order) {
    try {
      const raw = p === "gemini" ? await viaGemini(user) : await viaOllama(user);
      const valid = new Set(FIELDS.map((f) => f.key));
      const cols = new Set(headers);
      const mapping: Record<string, string> = {};
      const usedCols = new Set<string>();
      for (const c of raw.columns ?? []) {
        if (valid.has(c.field) && cols.has(c.column) && !mapping[c.field] && !usedCols.has(c.column)) {
          mapping[c.field] = c.column;
          usedCols.add(c.column);
        }
      }
      if (Object.keys(mapping).length === 0) continue;
      // keep a name-based guess for any field the model left out, as long as its column is still free
      for (const [k, v] of Object.entries(base)) if (!mapping[k] && !usedCols.has(v)) mapping[k] = v;
      const statusValues: Record<string, string> = {};
      for (const s of raw.statusValues ?? []) if ((STATUSES as readonly string[]).includes(s.meaning)) statusValues[s.value.trim().toLowerCase()] = s.meaning;
      tidy(mapping, statusValues, rows);
      const by = p === "gemini" ? `Gemini (${geminiModels()[0]})` : `Ollama (${process.env.OLLAMA_MODEL || "qwen2.5:3b"}, local)`;
      return { mapping, statusValues, notes: (raw.notes ?? "").slice(0, 300), by };
    } catch (e) {
      console.warn(`[adapter-draft] ${p} failed: ${(e as Error).message.slice(0, 120)}`);
    }
  }
  const sv: Record<string, string> = {};
  tidy(base, sv, rows);
  return { mapping: base, statusValues: sv, notes: "", by: "Column names only (the model was unavailable)" };
}
