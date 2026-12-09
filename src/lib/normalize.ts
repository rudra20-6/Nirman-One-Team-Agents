/**
 * Standardisation of the messy fields every portal sends: names (Indian naming conventions, spelling variants,
 * Telugu script), phones, dates of birth, districts, gender and education. Everything the matcher compares goes
 * through here, both for bulk migration and for live signups.
 */

/* ------------------------------------------------------------------ Telugu script -> Latin (enough for names) */

const TE_VOWELS: Record<string, string> = {
  "అ": "a", "ఆ": "aa", "ఇ": "i", "ఈ": "ee", "ఉ": "u", "ఊ": "oo", "ఋ": "ru", "ఎ": "e", "ఏ": "e", "ఐ": "ai",
  "ఒ": "o", "ఓ": "o", "ఔ": "au",
};
const TE_CONS: Record<string, string> = {
  "క": "k", "ఖ": "kh", "గ": "g", "ఘ": "gh", "ఙ": "n", "చ": "ch", "ఛ": "chh", "జ": "j", "ఝ": "jh", "ఞ": "n",
  "ట": "t", "ఠ": "th", "డ": "d", "ఢ": "dh", "ణ": "n", "త": "t", "థ": "th", "ద": "d", "ధ": "dh", "న": "n",
  "ప": "p", "ఫ": "ph", "బ": "b", "భ": "bh", "మ": "m", "య": "y", "ర": "r", "ల": "l", "వ": "v", "శ": "sh",
  "ష": "sh", "స": "s", "హ": "h", "ళ": "l", "క్ష": "ksh", "ఱ": "r",
};
const TE_SIGNS: Record<string, string> = {
  "ా": "aa", "ి": "i", "ీ": "ee", "ు": "u", "ూ": "oo", "ృ": "ru", "ె": "e", "ే": "e", "ై": "ai", "ొ": "o",
  "ో": "o", "ౌ": "au",
};
const TE_VIRAMA = "్";
const TE_ANUSVARA = "ం";

export function transliterateTelugu(input: string): string {
  if (!/[ఀ-౿]/.test(input)) return input;
  let out = "";
  const chars = [...input];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (TE_VOWELS[c]) out += TE_VOWELS[c];
    else if (TE_CONS[c]) {
      out += TE_CONS[c];
      const next = chars[i + 1];
      if (next === TE_VIRAMA) i++;
      else if (next && TE_SIGNS[next]) {
        out += TE_SIGNS[next];
        i++;
      } else out += "a";
    } else if (c === TE_ANUSVARA) out += "m";
    else if (TE_SIGNS[c]) out += TE_SIGNS[c];
    else out += c;
  }
  return out;
}

/* ------------------------------------------------------------------ names */

const HONORIFICS = new Set(["mr", "mrs", "ms", "miss", "smt", "shri", "kum", "kumari", "dr", "master", "baby", "late"]);
const NAME_ALIASES: Record<string, string> = {
  mohd: "mohammad", md: "mohammad", mohammed: "mohammad", muhammad: "mohammad", mohamed: "mohammad",
  mahammad: "mohammad", syed: "sayed", sk: "shaik", shaikh: "shaik", sheikh: "shaik",
};

/** Folds the usual spelling variants of Indian names onto one form: Lakshmi/Laxmi, Srinivas/Shrinivas, Ramesh/Ramessh. */
export function foldToken(token: string): string {
  let t = token.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z]/g, "");
  if (!t) return "";
  if (NAME_ALIASES[t]) t = NAME_ALIASES[t];
  t = t
    .replace(/ksh/g, "x")
    .replace(/ph/g, "f")
    .replace(/th/g, "t")
    .replace(/dh/g, "d")
    .replace(/bh/g, "b")
    .replace(/kh/g, "k")
    .replace(/gh/g, "g")
    .replace(/sh/g, "s")
    .replace(/ch/g, "c")
    .replace(/w/g, "v")
    .replace(/z/g, "j")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/aa/g, "a")
    .replace(/y$/, "i")
    .replace(/(.)\1+/g, "$1");
  return t;
}

export interface NameParts {
  /** folded tokens of 2+ letters, in original order */
  tokens: string[];
  /** single-letter initials ("K." in "K. Ravi Kumar") */
  initials: string[];
  /** sorted folded tokens joined, order independent */
  key: string;
  display: string;
}

export function parseName(raw: string | null | undefined): NameParts {
  const display = cleanDisplayName(raw);
  const latin = transliterateTelugu(display);
  const pieces = latin
    .replace(/[.,]/g, " ")
    .split(/\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const tokens: string[] = [];
  const initials: string[] = [];
  for (const p of pieces) {
    const lower = p.toLowerCase().replace(/[^a-z]/g, "");
    if (!lower || HONORIFICS.has(lower)) continue;
    if (lower.length === 1) initials.push(lower);
    else {
      const f = foldToken(lower);
      if (f) tokens.push(f);
    }
  }
  return { tokens, initials, key: [...tokens].sort().join(" "), display };
}

export function cleanDisplayName(raw: string | null | undefined): string {
  if (!raw) return "";
  const s = String(raw).replace(/\s+/g, " ").trim();
  if (/[ఀ-౿]/.test(s)) return s;
  // KANDULA RAVI KUMAR -> Kandula Ravi Kumar ; keep initials as "K."
  return s
    .split(" ")
    .map((w) => {
      if (/^[A-Za-z]\.?$/.test(w)) return w[0].toUpperCase() + ".";
      return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    })
    .join(" ");
}

/** A rough Indian-friendly phonetic code: first letter + consonant skeleton. Used only for blocking. */
export function phonetic(token: string): string {
  if (!token) return "";
  const head = token[0];
  const rest = token.slice(1).replace(/[aeiou]/g, "").replace(/(.)\1+/g, "$1");
  return (head + rest).slice(0, 5);
}

/* ------------------------------------------------------------------ Jaro-Winkler */

export function jaroWinkler(a: string, b: string): number {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const range = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const am = new Array(a.length).fill(false);
  const bm = new Array(b.length).fill(false);
  let matches = 0;
  for (let i = 0; i < a.length; i++) {
    const lo = Math.max(0, i - range);
    const hi = Math.min(i + range + 1, b.length);
    for (let j = lo; j < hi; j++) {
      if (bm[j] || a[i] !== b[j]) continue;
      am[i] = bm[j] = true;
      matches++;
      break;
    }
  }
  if (!matches) return 0;
  let t = 0;
  let k = 0;
  for (let i = 0; i < a.length; i++) {
    if (!am[i]) continue;
    while (!bm[k]) k++;
    if (a[i] !== b[k]) t++;
    k++;
  }
  const jaro = (matches / a.length + matches / b.length + (matches - t / 2) / matches) / 3;
  let prefix = 0;
  while (prefix < 4 && a[prefix] && a[prefix] === b[prefix]) prefix++;
  return jaro + prefix * 0.1 * (1 - jaro);
}

/* ------------------------------------------------------------------ phones, email */

/** Indian mobile -> last 10 digits, or null if it isn't a plausible mobile. */
export function normPhone(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const digits = String(raw).replace(/\D/g, "");
  if (digits.length < 10) return null;
  const last10 = digits.slice(-10);
  if (!/^[6-9]\d{9}$/.test(last10)) return null;
  if (/^(\d)\1{9}$/.test(last10)) return null; // 9999999999 placeholders
  return last10;
}

export function normEmail(raw: unknown): string | null {
  if (!raw) return null;
  const s = String(raw).trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : null;
}

export function maskPhone(p: string | null | undefined) {
  if (!p) return "";
  return "••••••" + p.slice(-4);
}

/* ------------------------------------------------------------------ dates of birth */

export type DobQuality = "exact" | "ambiguous" | "year_only" | "from_age" | "placeholder" | "unknown";

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

function iso(y: number, m: number, d: number): string | null {
  if (y < 1940 || y > 2030 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return dt.toISOString().slice(0, 10);
}

/**
 * Parses the date formats the portals use: 14/03/2007 (school sheets), 2007-03-14 (MIS), 14-Mar-2007 (CRM),
 * Excel serial numbers, a bare year, or "age 17". Indian convention: day first.
 */
export function parseDob(raw: unknown, today = new Date()): { dob: string | null; quality: DobQuality } {
  if (raw === null || raw === undefined || raw === "") return { dob: null, quality: "unknown" };
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    const d = raw.toISOString().slice(0, 10);
    return { dob: d, quality: d.endsWith("-01-01") ? "placeholder" : "exact" };
  }
  const s = String(raw).trim().toLowerCase();
  if (/^\d{5}$/.test(s)) {
    // Excel serial
    const d = new Date(Date.UTC(1899, 11, 30) + Number(s) * 86400000).toISOString().slice(0, 10);
    return { dob: d, quality: "exact" };
  }
  let m = s.match(/^age\s*(\d{1,2})$/) || s.match(/^(\d{1,2})\s*(yrs?|years?)$/);
  if (m) {
    const y = today.getUTCFullYear() - Number(m[1]);
    return { dob: `${y}-07-01`, quality: "from_age" };
  }
  m = s.match(/^(\d{4})$/);
  if (m) return { dob: `${m[1]}-07-01`, quality: "year_only" };
  m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) {
    const d = iso(+m[1], +m[2], +m[3]);
    return d ? { dob: d, quality: d.endsWith("-01-01") ? "placeholder" : "exact" } : { dob: null, quality: "unknown" };
  }
  m = s.match(/^(\d{1,2})[-/. ]([a-z]{3})[a-z]*[-/. ](\d{2,4})$/);
  if (m && MONTHS[m[2]]) {
    const y = m[3].length === 2 ? 2000 + +m[3] - (+m[3] > 30 ? 100 : 0) : +m[3];
    const d = iso(y, MONTHS[m[2]], +m[1]);
    return d ? { dob: d, quality: "exact" } : { dob: null, quality: "unknown" };
  }
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m) {
    const y = m[3].length === 2 ? 2000 + +m[3] - (+m[3] > 30 ? 100 : 0) : +m[3];
    const day = +m[1];
    const mon = +m[2];
    const d = iso(y, mon, day) ?? iso(y, day, mon);
    if (!d) return { dob: null, quality: "unknown" };
    if (day === 1 && mon === 1) return { dob: d, quality: "placeholder" };
    return { dob: d, quality: day <= 12 && mon <= 12 && day !== mon ? "ambiguous" : "exact" };
  }
  return { dob: null, quality: "unknown" };
}

export function ageOn(dob: string | null | undefined, on = new Date()): number | null {
  if (!dob) return null;
  const d = new Date(dob + "T00:00:00Z");
  let age = on.getUTCFullYear() - d.getUTCFullYear();
  const m = on.getUTCMonth() - d.getUTCMonth();
  if (m < 0 || (m === 0 && on.getUTCDate() < d.getUTCDate())) age--;
  return age;
}

/* ------------------------------------------------------------------ gender, education */

export function normGender(raw: unknown): "F" | "M" | "O" | null {
  if (!raw) return null;
  const s = String(raw).trim().toLowerCase();
  if (["f", "female", "girl", "woman", "స్త్రీ"].includes(s)) return "F";
  if (["m", "male", "boy", "man", "పురుషుడు"].includes(s)) return "M";
  if (["o", "other", "others", "transgender", "tg", "non-binary", "nonbinary"].includes(s)) return "O";
  return null;
}

export function normEducation(raw: unknown): string | null {
  if (!raw) return null;
  const s = String(raw).toLowerCase().replace(/\s+/g, " ").trim();
  const cls = s.match(/(?:class|std|grade|^)\s*(\d{1,2})(?:th)?\b/);
  if (/post ?grad|m\.?\s?sc|m\.?\s?tech|mca|mba|m\.?\s?com|\bma\b|\bpg\b/.test(s)) return "postgraduate";
  if (/grad|degree|b\.?\s?sc|b\.?\s?tech|b\.?\s?e\b|bca|b\.?\s?com|\bba\b|bba|b\.?\s?a\b/.test(s)) return "graduate";
  if (/diploma|iti|polytechnic/.test(s)) return "diploma";
  if (/inter|12|puc|hsc|\+2/.test(s)) return "class_12";
  if (/ssc|10th|matric/.test(s)) return "class_10";
  if (cls) {
    const n = Number(cls[1]);
    if (n >= 5 && n <= 10) return `class_${n}`;
    if (n === 11 || n === 12) return "class_12";
  }
  return null;
}

export function normDegree(raw: unknown): string | null {
  if (!raw) return null;
  const s = String(raw).toLowerCase().replace(/[\s.]/g, "");
  const map: [RegExp, string][] = [
    [/^btech|^be$|bachelorofengineering|bacheloroftechnology/, "B.Tech"],
    [/^mtech|^me$/, "M.Tech"],
    [/^mca/, "MCA"],
    [/^bca/, "BCA"],
    [/^msc/, "M.Sc"],
    [/^bsc/, "B.Sc"],
    [/^bcom/, "B.Com"],
    [/^mcom/, "M.Com"],
    [/^ba$|^bachelorofarts/, "B.A"],
    [/^bba/, "BBA"],
    [/^mba/, "MBA"],
  ];
  for (const [re, v] of map) if (re.test(s)) return v;
  return String(raw).trim();
}

/* ------------------------------------------------------------------ districts (Telangana 2016 reorganisation) */

/** New district -> the pre-2016 district it was carved out of. Matching compares at this level. */
export const DISTRICT_PARENT: Record<string, string> = {
  hyderabad: "hyderabad",
  "medchal-malkajgiri": "rangareddy",
  rangareddy: "rangareddy",
  vikarabad: "rangareddy",
  sangareddy: "medak",
  medak: "medak",
  siddipet: "medak",
  nalgonda: "nalgonda",
  "yadadri bhuvanagiri": "nalgonda",
  suryapet: "nalgonda",
  warangal: "warangal",
  hanamkonda: "warangal",
  jangaon: "warangal",
  mahabubabad: "warangal",
  karimnagar: "karimnagar",
  peddapalli: "karimnagar",
  jagtial: "karimnagar",
  "rajanna sircilla": "karimnagar",
  khammam: "khammam",
  "bhadradri kothagudem": "khammam",
  mahabubnagar: "mahabubnagar",
  wanaparthy: "mahabubnagar",
  nagarkurnool: "mahabubnagar",
  "jogulamba gadwal": "mahabubnagar",
  narayanpet: "mahabubnagar",
  nizamabad: "nizamabad",
  kamareddy: "nizamabad",
  adilabad: "adilabad",
  nirmal: "adilabad",
  mancherial: "adilabad",
  visakhapatnam: "visakhapatnam",
  krishna: "krishna",
  ntr: "krishna",
  guntur: "guntur",
  "bengaluru urban": "bengaluru urban",
  chennai: "chennai",
  pune: "pune",
};

const DISTRICT_ALIASES: Record<string, string> = {
  "ranga reddy": "rangareddy",
  "r.r. dist": "rangareddy",
  "rr dist": "rangareddy",
  "r r district": "rangareddy",
  "medchal": "medchal-malkajgiri",
  "medchal malkajgiri": "medchal-malkajgiri",
  "malkajgiri": "medchal-malkajgiri",
  "hyd": "hyderabad",
  "secunderabad": "hyderabad",
  "mahbubnagar": "mahabubnagar",
  "mahaboobnagar": "mahabubnagar",
  "bhongir": "yadadri bhuvanagiri",
  "yadadri": "yadadri bhuvanagiri",
  "vizag": "visakhapatnam",
  "vishakapatnam": "visakhapatnam",
  "vijayawada": "ntr",
  "bangalore": "bengaluru urban",
  "bengaluru": "bengaluru urban",
  "madras": "chennai",
};

export function normDistrict(raw: unknown): string | null {
  if (!raw) return null;
  let s = String(raw).toLowerCase().replace(/\bdist(rict)?\.?\b/g, "").replace(/[_]/g, " ").replace(/\s+/g, " ").trim();
  if (DISTRICT_ALIASES[s]) s = DISTRICT_ALIASES[s];
  return s || null;
}

export function districtRegion(d: string | null | undefined): string | null {
  if (!d) return null;
  return DISTRICT_PARENT[d] ?? d;
}

export function districtLabel(d: string | null | undefined): string {
  if (!d) return "";
  return d
    .split(/([ -])/)
    .map((w) => (w === " " || w === "-" ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join("");
}
