/**
 * Makes data/samples/partner_trainees_sahaya.csv: a trainee list from an outside partner NGO, used to demo the
 * "a dataset we have never seen" adapter. Its column names are deliberately unlike any of our own portals.
 *
 *   npx tsx scripts/make-partner-csv.ts
 *
 * What is in it (about 80 rows):
 *   - 36 people who are already in the registry (taken from the Skill Centre export), written the way a partner would:
 *     given name first, dates like "12 Apr 2002", some with a different phone number than we hold
 *   - 30 people who are new
 *   - 5 who are too young for Skill Centres, 3 rows with no name or no way to identify the person,
 *     2 exact repeats, and a pair of twins (same birth date and father, different given names)
 */
import fs from "node:fs";
import Papa from "papaparse";

let seed = 20261209;
const rand = () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const int = (a: number, b: number) => Math.floor(rand() * (b - a + 1)) + a;
const pick = <T,>(xs: T[]) => xs[int(0, xs.length - 1)];
const shuffle = <T,>(xs: T[]) => xs.map((x) => [rand(), x] as const).sort((a, b) => a[0] - b[0]).map((p) => p[1]);

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const TRADES = ["Tailoring", "Retail Sales", "Electrician", "Spoken English", "Data Entry", "Beauty Care"];
const fmtDate = (d: Date, style: number) => {
  const dd = d.getUTCDate(), mm = d.getUTCMonth(), yy = d.getUTCFullYear();
  if (style === 0 || dd <= 12) return `${dd} ${MON[mm]} ${yy}`; // "12 Apr 2002"
  return `${String(dd).padStart(2, "0")}/${String(mm + 1).padStart(2, "0")}/${yy}`; // only when day > 12, so it is not ambiguous
};
const phoneStyle = (p: string) => {
  const r = rand();
  return r < 0.4 ? p : r < 0.7 ? `+91 ${p}` : `${p.slice(0, 5)} ${p.slice(5)}`;
};
const newPhone = () => `${pick(["6", "7", "8", "9"])}${String(int(100000000, 999999999))}`;
const eduOf = (q: string) => (/^(SSC|10)/i.test(q) ? "10th" : /inter|12/i.test(q) ? "Intermediate" : /iti|diploma/i.test(q) ? "ITI" : "Degree");
const resultPick = () => {
  const r = rand();
  return r < 0.7 ? "Passed" : r < 0.85 ? "Left midway" : "Ongoing";
};

const GIVEN_F = ["Anitha", "Bhavya", "Chandana", "Deepthi", "Harini", "Keerthi", "Lavanya", "Madhavi", "Nikhitha", "Pooja", "Radhika", "Sirisha", "Swathi", "Tejaswini", "Uma"];
const GIVEN_M = ["Akhil", "Bharath", "Charan", "Dinesh", "Eshwar", "Ganesh", "Harsha", "Jagadeesh", "Karthik", "Mahesh", "Naresh", "Praveen", "Rakesh", "Sandeep", "Venu"];
const SUR = ["Reddy", "Goud", "Naidu", "Rao", "Yadav", "Chary", "Patel", "Kumar", "Mudiraj", "Sharma", "Begum", "Khan"];
const DIST = ["Hyderabad", "Warangal", "Karimnagar", "Nalgonda", "Khammam", "Nizamabad", "Mahabubnagar", "Medak", "Siddipet", "Adilabad"];
const EDU = ["10th", "Intermediate", "ITI", "Degree"];

type Row = Record<string, string>;
const cols = ["Trainee Code", "Trainee", "Sex", "Born on", "Cell", "Father", "Hometown", "Last exam passed", "Trade", "Result"];
const rows: Row[] = [];
let n = 0;
const code = () => `SF-${String(++n + 100).padStart(4, "0")}`;
const add = (r: Omit<Row, "Trainee Code">) => rows.push({ "Trainee Code": code(), ...r } as Row);

/* ---- 1. people already in the registry (Skill Centre export), re-written in the partner's style */
const raw = Papa.parse<Row>(fs.readFileSync("data/legacy/skill_centres_enrollments.csv", "utf8"), { header: true, skipEmptyLines: true }).data;
const seen = new Set<string>();
const existing = shuffle(raw)
  .filter((r) => {
    const m = r["DOB"]?.match(/^(\d{2})-(\d{2})-(\d{4})$/);
    if (!m || !r["Mobile No"] || !r["Father Name"] || r["Status"] !== "Completed") return false;
    const y = Number(m[3]);
    if (y < 1996 || y > 2005) return false;
    const key = r["Candidate Name"].toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  })
  .slice(0, 36);
existing.forEach((r, i) => {
  const [, dd, mm, yy] = r["DOB"].match(/^(\d{2})-(\d{2})-(\d{4})$/)!;
  const d = new Date(Date.UTC(Number(yy), Number(mm) - 1, Number(dd)));
  const parts = r["Candidate Name"].trim().split(/\s+/); // the Skill Centre export writes surname first
  const given = parts.slice(1).join(" ") || parts[0];
  const sur = parts[0];
  const name = i % 9 === 4 ? `${given[0]}. ${sur}` : `${given} ${sur}`;
  const phone = rand() < 0.3 ? newPhone() : r["Mobile No"].replace(/\D/g, "").slice(-10);
  add({ Trainee: name, Sex: r["Sex"] === "F" ? "F" : "M", "Born on": fmtDate(d, i % 3), Cell: phoneStyle(phone), Father: r["Father Name"], Hometown: r["District"] || pick(DIST), "Last exam passed": eduOf(r["Qualification"] ?? ""), Trade: pick(TRADES), Result: resultPick() });
});

/* ---- 2. new people */
for (let i = 0; i < 30; i++) {
  const f = rand() < 0.5;
  const sur = pick(SUR);
  const d = new Date(Date.UTC(int(1996, 2005), int(0, 11), int(1, 28)));
  add({ Trainee: `${pick(f ? GIVEN_F : GIVEN_M)} ${sur}`, Sex: f ? "F" : "M", "Born on": fmtDate(d, int(0, 1)), Cell: phoneStyle(newPhone()), Father: `${pick(GIVEN_M)} ${sur}`, Hometown: pick(DIST), "Last exam passed": pick(EDU), Trade: pick(TRADES), Result: resultPick() });
}

/* ---- 3. twins: same birth date and father, different given names */
{
  const d = new Date(Date.UTC(2003, 5, 14));
  const dad = "Nalla Venkatesh";
  add({ Trainee: "Sravani Nalla", Sex: "F", "Born on": fmtDate(d, 0), Cell: phoneStyle(newPhone()), Father: dad, Hometown: "Karimnagar", "Last exam passed": "Intermediate", Trade: "Tailoring", Result: "Ongoing" });
  add({ Trainee: "Sravya Nalla", Sex: "F", "Born on": fmtDate(d, 0), Cell: phoneStyle(newPhone()), Father: dad, Hometown: "Karimnagar", "Last exam passed": "Intermediate", Trade: "Tailoring", Result: "Ongoing" });
}

/* ---- 4. too young for Skill Centres (they will be rejected when eligibility is enforced) */
for (let i = 0; i < 5; i++) {
  const d = new Date(Date.UTC(int(2009, 2011), int(0, 11), int(1, 28)));
  add({ Trainee: `${pick(GIVEN_F)} ${pick(SUR)}`, Sex: "F", "Born on": fmtDate(d, 0), Cell: phoneStyle(newPhone()), Father: `${pick(GIVEN_M)} ${pick(SUR)}`, Hometown: pick(DIST), "Last exam passed": "10th", Trade: pick(TRADES), Result: "Ongoing" });
}

/* ---- 5. rows that cannot be used */
add({ Trainee: "", Sex: "M", "Born on": "03 Mar 2001", Cell: phoneStyle(newPhone()), Father: "Ramesh", Hometown: "Warangal", "Last exam passed": "10th", Trade: "Electrician", Result: "Passed" });
add({ Trainee: "", Sex: "F", "Born on": "", Cell: "", Father: "", Hometown: "Medak", "Last exam passed": "Intermediate", Trade: "Data Entry", Result: "Left midway" });
add({ Trainee: "Mohd Imran", Sex: "M", "Born on": "", Cell: "", Father: "", Hometown: "Hyderabad", "Last exam passed": "ITI", Trade: "Electrician", Result: "Passed" });

/* ---- 6. two exact repeats (the partner pasted two rows twice) */
const dupes = [rows[3], rows[17]].map((r) => ({ ...r, "Trainee Code": code() }));
rows.push(...dupes.map((r, i) => ({ ...r, "Trainee Code": rows[i === 0 ? 3 : 17]["Trainee Code"] }))); // same code and same row: a true repeat

const out = shuffle(rows);
fs.mkdirSync("data/samples", { recursive: true });
fs.writeFileSync("data/samples/partner_trainees_sahaya.csv", Papa.unparse({ fields: cols, data: out.map((r) => cols.map((c) => r[c] ?? "")) }, { newline: "\r\n" }) + "\r\n");
console.log(`wrote data/samples/partner_trainees_sahaya.csv: ${out.length} rows (${existing.length} existing, 30 new, 2 twins, 5 under 18, 3 unusable, 2 repeats)`);
