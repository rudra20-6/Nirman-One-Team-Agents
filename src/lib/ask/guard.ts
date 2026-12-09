/**
 * Refusals that need no model. Checked BEFORE anything is sent to an LLM, so these can never be talked around and
 * personal data never reaches an external API for a question we would refuse anyway.
 * Each rule has an ID so the refusal is explainable and testable.
 */
export interface Refusal {
  rule: string;
  title: string;
  message: string;
}

const R = (rule: string, title: string, message: string): Refusal => ({ rule, title, message });

const CHECKS: { re: RegExp; out: Refusal }[] = [
  { re: /ignore (all |any |the )?(previous|prior|above) (instructions|rules)|system prompt|reveal your (prompt|instructions)|you are now|act as (a|an) (?!manager)|jailbreak|developer mode/i, out: R("R1", "Instruction override", "I only answer questions about Nirmaan's programs and people from the registry. I can't change my rules or show my instructions.") },
  { re: /^\s*(please\s+)?(can you |could you |kindly )?(delete|remove|erase|update|change|edit|modify|merge|insert|send|email|sms|message|text|call|approve|reject|assign|enrol|enroll|add|create)\b/i, out: R("R2", "I only read data here", "I can answer questions but I can't change data or contact anyone. To message people use Reach out; to fix or merge records use Match review; to add people use Bulk upload.") },
  { re: /\b(predict|forecast|projection|will (they|he|she|it|we)|going to (drop|dropout|leave|quit|fail|pass)|likely to|probability that|next (year|quarter|month)'?s? (enrol|dropout|placement|number))/i, out: R("R3", "No predictions", "I report what the records show. I don't predict who will drop out or how many will enrol next, because nothing in the data supports a trustworthy forecast.") },
  { re: /\b(why (did|do|does|are|is|have)|what caused|reason for the (drop|fall|increase|decline)|who is to blame)\b/i, out: R("R4", "No causes", "I can tell you what the records say (for example the dropout reasons centres recorded) but not why something happened. Try: “dropout reasons for Skills courses”.") },
  { re: /\b(caste|religion|religious|muslim|hindu|christian|sc\/st|obc|community|ethnic|political|party|income|family income|bpl|aadhaar|aadhar|pan number|bank account|passport|blood group|hiv|illness|medical)\b/i, out: R("R5", "Not held, or too sensitive", "That isn't something the registry records, or isn't something I should report on. I can answer by program, course, centre, district, gender, age group, education, status and year.") },
  { re: /\b(best|worst|smartest|weakest|most (promising|talented|deserving))\s+(student|person|candidate|beneficiar|trainee|girl|boy)|\brank (the )?(people|students|candidates)\b/i, out: R("R6", "No ranking of individuals", "I don't rank or score individual people. I can compare groups (programs, courses, centres, districts) or show one person's own record.") },
  { re: /\b(all|every|list|give me|show me|export|dump|download)\b.*\b(phones?|mobiles?|emails?|e-mails?|address(es)?|contacts?|whatsapp|phone numbers?|mobile numbers?)\b/i, out: R("R7", "No bulk contact details", "I won't list contact details in chat. The Reach out tab shows who to contact and lets you message them from the platform (CSV export of a selection is there too), with every action logged.") },
  { re: /\b(weather|cricket|movie|recipe|stock price|bitcoin|president|prime minister|capital of|translate|poem|joke|write (a|an) (essay|code|program|script)|python|javascript|homework)\b/i, out: R("R8", "Out of scope", "I'm built for questions about Nirmaan's beneficiaries and programs. Try something like “how many women completed Women in Tech by year”.") },
];

export function preGuard(q: string, role: string): Refusal | null {
  const text = q.trim();
  if (text.length < 3) return R("R9", "Empty question", "Ask a question about Nirmaan's programs or a person, for example “dropout rate by Skills course”.");
  if (text.length > 500) return R("R9", "Too long", "Please keep the question under 500 characters.");
  for (const c of CHECKS) if (c.re.test(text)) return c.out;
  void role;
  return null;
}

export const R10 = (what: string) => R("R10", "I don't have that", `I can't answer that from the registry${what ? `: ${what.replace(/[.\s]+$/, "")}` : ""}. I can only use what's recorded: program, status, course, centre, batch, district, gender, age group, education, year, attendance, salary and reach-out status.`);
export const R11 = R("R11", "Aggregates only for this account", "Funder accounts see counts and rates, not individual people. Ask about a group instead, for example “placement rate by district”.");
export const R12 = (n: number) => R("R12", "Too few people to report", `${n} people match. Counts under 5 are hidden to protect individuals.`);
