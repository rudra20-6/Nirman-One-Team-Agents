/**
 * Conversational wording. The planner picks the query; this step turns the RETURNED ROWS into a short, friendly answer.
 * The model only ever sees the data it must talk about, and every number in its reply is checked against that data.
 * If a number does not appear (or the model is slow or unavailable), the caller falls back to the plain template wording.
 *
 * Privacy: group statistics may go to Gemini. Anything about one named person is written by the local model only.
 */

export interface Narration {
  text: string;
  by: string;
}

const SYSTEM_GROUP = `You are Nirmaan One's data assistant, talking to a programme manager at an Indian education and skilling charity.
Write a short, friendly, plain-English answer (2 to 4 sentences) to the QUESTION using ONLY the figures in DATA.
- Quote figures exactly as given. Never invent, estimate or add numbers that are not in DATA.
- Start with the direct answer, then add one useful observation (the highest, the lowest, the gap, or a trend).
- If there is a CAVEAT, mention it briefly in plain words.
- Do not mention SQL, tables, JSON, queries or "the data shows". No bullet lists, no markdown.`;

const SYSTEM_PERSON = `You are Nirmaan One's assistant for programme staff, answering a question about ONE beneficiary.
Answer using ONLY the FACTS given. If the answer is not in the FACTS, say clearly that the record does not say. Never guess.
- Be warm and brief: 2 to 4 sentences, plain English. Use the person's first name, not "he" or "she".
- Quote dates and numbers exactly as in FACTS. Do not give advice that is not supported by the FACTS.
- No bullet lists, no markdown, no mention of "FACTS" or "the record" more than once.`;

/** Every number with 2+ digits (or a decimal) in the reply must come from the data, allowing for rounding. */
export function groundedIn(reply: string, allowed: string): boolean {
  const clean = (s: string) => s.replace(/(\d),(\d)/g, "$1$2");
  const al = clean(allowed);
  const nums = (clean(al).match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  for (const tok of clean(reply).match(/\d+(?:\.\d+)?/g) ?? []) {
    const n = Number(tok);
    if (!tok.includes(".") && n < 10) continue;
    if (al.includes(tok)) continue;
    if (nums.some((a) => Math.abs(a - n) <= (tok.includes(".") ? 0.051 : 0.5))) continue;
    return false;
  }
  return true;
}

async function viaGemini(system: string, user: string): Promise<string> {
  const { GoogleGenAI } = await import("@google/genai");
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const first = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
  const fb = process.env.GEMINI_FALLBACK_MODEL ?? "gemini-3.5-flash-lite";
  let lastErr: unknown;
  for (const model of fb && fb !== first ? [first, fb] : [first]) {
    try {
      const r = await Promise.race([
        ai.models.generateContent({ model, contents: user, config: { systemInstruction: system, temperature: 0.3, maxOutputTokens: 320 } }),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error(`${model} timed out`)), 7000)),
      ]);
      return (r.text ?? "").trim();
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

async function viaOllama(system: string, user: string, timeoutMs: number): Promise<string> {
  const r = await fetch(`${process.env.OLLAMA_URL || "http://localhost:11434"}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({
      model: process.env.OLLAMA_MODEL || "qwen2.5:3b",
      stream: false,
      think: false,
      keep_alive: "30m",
      options: { temperature: 0.3, num_ctx: 4096, num_predict: 260 },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!r.ok) throw new Error(`Ollama answered ${r.status}`);
  const j = (await r.json()) as { message?: { content?: string } };
  return (j.message?.content ?? "").trim();
}

const tidy = (s: string) => s.replace(/\*\*/g, "").replace(/^["“]|["”]$/g, "").replace(/\s+\n/g, "\n").trim();

/** Group statistics: Gemini when a key is set, else the local model. Returns null if anything is off, so the template is used. */
export async function narrateGroup(args: { question: string; measure: string; unit?: string; filters: string[]; groupedBy: string[]; caveat?: string; hidden?: number; rows: { label: string; value: string }[] }): Promise<Narration | null> {
  const provider = (process.env.LLM_PROVIDER || "gemini").toLowerCase();
  if (provider === "none") return null;
  const data = args.rows.slice(0, 15).map((r) => `${r.label}: ${r.value}`).join("\n");
  const user = `QUESTION: ${args.question}\nMEASURE: ${args.measure}${args.unit ? ` (${args.unit})` : ""}\nFILTERS: ${args.filters.join("; ") || "none"}\nGROUPED BY: ${args.groupedBy.join(", ") || "nothing (a single figure)"}\nCAVEAT: ${args.caveat ?? "none"}${args.hidden ? `\nNOTE: ${args.hidden} small groups were hidden to protect privacy.` : ""}\nDATA:\n${data}`;
  // the small local model writes poor summaries of many rows, so it is only used when it is the chosen provider or there is no Gemini key
  const order: ("gemini" | "ollama")[] = provider === "ollama" ? ["ollama"] : process.env.GEMINI_API_KEY ? ["gemini"] : ["ollama"];
  for (const p of order) {
    try {
      const text = tidy(p === "gemini" ? await viaGemini(SYSTEM_GROUP, user) : await viaOllama(SYSTEM_GROUP, user, 12000));
      if (text.length < 8) continue;
      if (!groundedIn(text, `${data}\n${args.question}\n${args.filters.join(" ")}\n${args.rows.length}`)) {
        console.warn(`[narrate] ${p} reply rejected (a figure is not in the data): ${text.slice(0, 160)}`);
        continue;
      }
      return { text, by: p === "gemini" ? `Gemini (${process.env.GEMINI_MODEL || "gemini-3.1-flash-lite"})` : `Ollama (${process.env.OLLAMA_MODEL || "qwen2.5:3b"}, local)` };
    } catch (e) {
      console.warn(`[narrate] ${p} failed: ${(e as Error).message.slice(0, 120)}`);
    }
  }
  return null;
}

/** One person: the local model only. Personal details never leave this machine. */
export async function narratePerson(question: string, facts: string): Promise<Narration | null> {
  if ((process.env.LLM_PROVIDER || "gemini").toLowerCase() === "none") return null;
  try {
    const text = tidy(await viaOllama(SYSTEM_PERSON, `QUESTION: ${question}\nFACTS:\n${facts}`, 40000));
    if (text.length < 8) return null;
    if (!groundedIn(text, `${facts}\n${question}`)) return null;
    return { text, by: `Ollama (${process.env.OLLAMA_MODEL || "qwen2.5:3b"}, local)` };
  } catch {
    return null;
  }
}
