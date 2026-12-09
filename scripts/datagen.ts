/**
 * Synthetic data for Nirmaan One.
 *
 * Method: simulate real lives first (school -> college -> skilling -> jobs, 2017-2026), then write what each
 * legacy portal would have recorded about those lives, in that portal's own format, with its own IDs and its own
 * mistakes. The truth (which portal record belongs to which real person) is written to data/_truth and is never
 * loaded into the app; it is only used to score the matcher.
 *
 * Output (data/legacy):
 *   school_adoption_students.xlsx       School coordinators' master sheet          SAP-<udise>-<n>
 *   shiksha_registrations.csv           Learning Platform / Women in Tech export   SHK-<yy>-<n>
 *   skill_centres_enrollments.csv       nirmaanskills.org MIS export (has a double-exported centre)  NSK/<CEN>/<yy>/<n>
 *   impact_hiring_jobseekers.json       Impact Hiring CRM API export               IHJS-<n>
 *   vidya_helpline_calls_2025.csv       Helpline call log (old schema: caller_mobile)   held back for the live demo
 *   vidya_helpline_calls_2026.csv       Helpline call log (new schema: contact_no)      held back for the live demo
 * data/samples: skills_applicants_jan2027.xlsx (bulk-upload demo, using the Nirmaan One template)
 * data/reference: sites.json, batches.json
 *
 *   npx tsx scripts/datagen.ts            (DATAGEN_PEOPLE, DATAGEN_SEED from .env)
 */
import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import Papa from "papaparse";

/* ------------------------------------------------------------------ setup */

const ROOT = process.cwd();
loadEnv();
const N_PEOPLE = Number(process.env.DATAGEN_PEOPLE || 30000);
const SEED = Number(process.env.DATAGEN_SEED || 2026);
const TODAY = new Date("2026-12-09T00:00:00Z");
const OUT = path.join(ROOT, "data");

function loadEnv() {
  const p = path.join(process.cwd(), ".env");
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
}

let state = SEED >>> 0;
function rand() {
  state = (state + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const chance = (p: number) => rand() < p;
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];
const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
const pad = (n: number, w: number) => String(n).padStart(w, "0");

/* ------------------------------------------------------------------ names and places */

const TELUGU_MALE = ["Ravi", "Suresh", "Ramesh", "Mahesh", "Naveen", "Praveen", "Srinivas", "Venkatesh", "Sai", "Kiran", "Rajesh", "Anil", "Sunil", "Vamshi", "Chaitanya", "Yashwanth", "Prashanth", "Harish", "Nagaraju", "Shiva", "Ganesh", "Teja", "Akhil", "Sandeep", "Manoj", "Rakesh", "Vinay", "Arjun", "Karthik", "Bhanu", "Pavan", "Ajay", "Raju", "Lokesh", "Durga Prasad", "Sai Kumar", "Ravi Kumar", "Anil Kumar", "Uday", "Siddharth"];
const TELUGU_FEMALE = ["Lakshmi", "Priya", "Anusha", "Kavya", "Sravani", "Swathi", "Haritha", "Deepika", "Keerthi", "Sushma", "Bhavani", "Divya", "Pooja", "Sowmya", "Ramya", "Mounika", "Sindhu", "Pavani", "Navya", "Sneha", "Madhuri", "Jyothi", "Sirisha", "Tejaswini", "Harika", "Lavanya", "Manasa", "Nandini", "Revathi", "Sai Priya", "Vijaya Lakshmi", "Bhargavi", "Akhila", "Mamatha", "Shirisha", "Anjali", "Varsha", "Pranathi", "Sahithi", "Yamini"];
const MUSLIM_MALE = ["Mohammed Imran", "Syed Sameer", "Mohammed Arif", "Shaik Rizwan", "Mohammed Faizan", "Syed Arshad", "Abdul Rahman", "Mohammed Irfan", "Shaik Javeed", "Mohammed Salman"];
const MUSLIM_FEMALE = ["Ayesha", "Fatima", "Sana", "Heena", "Afreen", "Nazia", "Shabana", "Zoya", "Rubeena", "Asma"];
const TELUGU_SURNAMES = ["Kandula", "Reddy", "Goud", "Yadav", "Naidu", "Gaddam", "Bandi", "Kommu", "Boddu", "Mekala", "Vemula", "Pulla", "Chinthala", "Pasupuleti", "Bollam", "Dasari", "Erra", "Gajula", "Jangam", "Kasula", "Madasu", "Nalla", "Pendem", "Ramagiri", "Sirikonda", "Thota", "Udari", "Vadla", "Yerra", "Ankam", "Bairi", "Cheruku", "Dharavath", "Golla", "Kurra", "Mamidi", "Neelam", "Oruganti", "Puli", "Sunkari", "Thallapally", "Vanga", "Banoth", "Ponnam", "Katta"];
const MUSLIM_SURNAMES = ["Mohammed", "Syed", "Shaik", "Khan", "Ali", "Pasha"];
const HUSBAND_SURNAMES = ["Reddy", "Goud", "Yadav", "Rao", "Naidu", "Sharma", "Varma", "Chary", "Babu", "Kumar"];

/** spelling variants a different data-entry person might type */
const VARIANTS: Record<string, string[]> = {
  Lakshmi: ["Laxmi", "Lakshmy", "Laxmy"],
  Srinivas: ["Shrinivas", "Srinivaas", "Sreenivas"],
  Swathi: ["Swati", "Swaathi"],
  Sravani: ["Shravani", "Sravanee"],
  Keerthi: ["Keerti", "Kirthi"],
  Deepika: ["Dipika", "Deepikaa"],
  Naveen: ["Navin", "Naveenn"],
  Praveen: ["Pravin", "Praveenn"],
  Prashanth: ["Prasanth", "Prashant"],
  Yashwanth: ["Yashwant", "Yeshwanth"],
  Haritha: ["Harita", "Haritha"],
  Mohammed: ["Mohd", "Md", "Mohammad", "Muhammad"],
  Bhavani: ["Bavani", "Bhavanee"],
  Chaitanya: ["Chaithanya", "Chaitania"],
  Venkatesh: ["Venkatesh", "Venkatessh"],
  Sai: ["Sayi", "Sai"],
  Shaik: ["Sk", "Shaikh", "Sheikh"],
  Jyothi: ["Jyoti", "Jothi"],
  Sowmya: ["Soumya", "Saumya"],
  Ramya: ["Ramyaa", "Ramya"],
};

/** Telugu-script spellings used in some school sheets */
const TELUGU_SCRIPT: Record<string, string> = {
  Ravi: "రవి", Kumar: "కుమార్", Lakshmi: "లక్ష్మి", Sai: "సాయి", Priya: "ప్రియ", Ramesh: "రమేష్", Suresh: "సురేష్",
  Anusha: "అనూష", Kavya: "కావ్య", Srinivas: "శ్రీనివాస్", Divya: "దివ్య", Mahesh: "మహేష్", Pooja: "పూజ",
};

interface District { name: string; old: string; villages: string[]; schoolDistrict: boolean }
const DISTRICTS: District[] = [
  { name: "Hyderabad", old: "Hyderabad", villages: ["Amberpet", "Golconda", "Musheerabad", "Bahadurpura", "Khairatabad", "Saidabad"], schoolDistrict: true },
  { name: "Medchal-Malkajgiri", old: "Ranga Reddy", villages: ["Ghatkesar", "Keesara", "Medchal", "Shamirpet", "Dundigal", "Uppal"], schoolDistrict: true },
  { name: "Rangareddy", old: "Ranga Reddy", villages: ["Shamshabad", "Ibrahimpatnam", "Chevella", "Maheshwaram", "Kandukur", "Moinabad"], schoolDistrict: true },
  { name: "Vikarabad", old: "Ranga Reddy", villages: ["Tandur", "Parigi", "Pudur", "Dharur"], schoolDistrict: true },
  { name: "Sangareddy", old: "Medak", villages: ["Patancheru", "Zaheerabad", "Narayankhed", "Sadasivpet", "Jinnaram"], schoolDistrict: true },
  { name: "Siddipet", old: "Medak", villages: ["Gajwel", "Dubbak", "Husnabad", "Cheriyal"], schoolDistrict: true },
  { name: "Nalgonda", old: "Nalgonda", villages: ["Miryalaguda", "Devarakonda", "Nakrekal", "Chityal"], schoolDistrict: true },
  { name: "Yadadri Bhuvanagiri", old: "Nalgonda", villages: ["Bhongir", "Choutuppal", "Alair", "Ramannapet"], schoolDistrict: true },
  { name: "Warangal", old: "Warangal", villages: ["Narsampet", "Wardhannapet", "Parkal", "Raiparthy"], schoolDistrict: true },
  { name: "Hanamkonda", old: "Warangal", villages: ["Kazipet", "Hasanparthy", "Elkathurthy"], schoolDistrict: true },
  { name: "Karimnagar", old: "Karimnagar", villages: ["Huzurabad", "Jammikunta", "Choppadandi", "Manakondur"], schoolDistrict: true },
  { name: "Khammam", old: "Khammam", villages: ["Madhira", "Sathupalli", "Wyra", "Kusumanchi"], schoolDistrict: false },
  { name: "Mahabubnagar", old: "Mahabubnagar", villages: ["Jadcherla", "Devarakadra", "Bhoothpur"], schoolDistrict: false },
  { name: "Nizamabad", old: "Nizamabad", villages: ["Bodhan", "Armoor", "Banswada"], schoolDistrict: false },
  { name: "Visakhapatnam", old: "Visakhapatnam", villages: ["Gajuwaka", "Madhurawada", "Pendurthi", "Anakapalle"], schoolDistrict: false },
  { name: "NTR", old: "Krishna", villages: ["Vijayawada", "Ibrahimpatnam", "Nandigama"], schoolDistrict: false },
  { name: "Guntur", old: "Guntur", villages: ["Tenali", "Mangalagiri", "Narasaraopet"], schoolDistrict: false },
  { name: "Bengaluru Urban", old: "Bengaluru Urban", villages: ["Yelahanka", "KR Puram", "Hebbal"], schoolDistrict: false },
  { name: "Chennai", old: "Chennai", villages: ["Tambaram", "Ambattur", "Velachery"], schoolDistrict: false },
  { name: "Pune", old: "Pune", villages: ["Hadapsar", "Pimpri", "Kothrud"], schoolDistrict: false },
];
const SCHOOL_DISTRICTS = DISTRICTS.filter((d) => d.schoolDistrict);

/* ------------------------------------------------------------------ reference data: sites, batches */

interface Site { id: string; kind: "school" | "centre" | "employer" | "institution"; name: string; district: string; city: string; program?: string }
const sites: Site[] = [];

const schools: Site[] = [];
for (let i = 0; i < 60; i++) {
  const d = SCHOOL_DISTRICTS[i % SCHOOL_DISTRICTS.length];
  const v = d.villages[Math.floor(i / SCHOOL_DISTRICTS.length) % d.villages.length];
  const udise = `36${pad(1000 + i * 37, 4)}${pad(i, 3)}${int(100, 999)}`;
  const s: Site = { id: udise, kind: "school", name: `ZPHS ${v}${i >= SCHOOL_DISTRICTS.length * d.villages.length ? " (Girls)" : ""}`, district: d.name, city: v, program: "SCHOOL" };
  schools.push(s);
}
// make school names unique
const seen = new Map<string, number>();
for (const s of schools) {
  const n = (seen.get(s.name) ?? 0) + 1;
  seen.set(s.name, n);
  if (n > 1) s.name = `${s.name.replace(" (Girls)", "")} No.${n}`;
}
sites.push(...schools);

const CENTRE_LOCS: [string, string, string][] = [
  ["KKP", "Kukatpally", "Medchal-Malkajgiri"], ["DSN", "Dilsukhnagar", "Rangareddy"], ["AMP", "Ameerpet", "Hyderabad"],
  ["UPL", "Uppal", "Medchal-Malkajgiri"], ["MHD", "Mehdipatnam", "Hyderabad"], ["SEC", "Secunderabad", "Hyderabad"],
  ["PTC", "Patancheru", "Sangareddy"], ["SDP", "Siddipet", "Siddipet"], ["NLG", "Nalgonda", "Nalgonda"],
  ["BNG", "Bhongir", "Yadadri Bhuvanagiri"], ["WGL", "Warangal", "Warangal"], ["HNK", "Hanamkonda", "Hanamkonda"],
  ["KRM", "Karimnagar", "Karimnagar"], ["KMM", "Khammam", "Khammam"], ["MBN", "Mahabubnagar", "Mahabubnagar"],
  ["NZB", "Nizamabad", "Nizamabad"], ["VSP", "Gajuwaka", "Visakhapatnam"], ["VJA", "Vijayawada", "NTR"],
  ["GNT", "Guntur", "Guntur"], ["BLR", "KR Puram", "Bengaluru Urban"], ["CHN", "Tambaram", "Chennai"], ["PUN", "Hadapsar", "Pune"],
];
const centres: Site[] = CENTRE_LOCS.map(([code, city, district]) => ({ id: `CEN-${code}`, kind: "centre", name: `Nirmaan Skill Centre, ${city}`, district, city, program: "SKILLS" }));
sites.push(...centres);
const witHubs: Site[] = [
  { id: "WIT-HYD", kind: "centre", name: "Women in Tech Hub, Hyderabad", district: "Hyderabad", city: "Hyderabad", program: "WIT" },
  { id: "WIT-VSP", kind: "centre", name: "Women in Tech Hub, Visakhapatnam", district: "Visakhapatnam", city: "Visakhapatnam", program: "WIT" },
  { id: "WIT-BLR", kind: "centre", name: "Women in Tech Hub, Bengaluru", district: "Bengaluru Urban", city: "Bengaluru", program: "WIT" },
];
sites.push(...witHubs);

const EMP_A = ["Deccan", "Charminar", "Godavari", "Krishna", "Golconda", "Bhagyanagar", "Kakatiya", "Nizam", "Sahyadri", "Coromandel", "Vindhya", "Tungabhadra", "Banjara", "Lumbini", "Hussain"];
const EMP_B = ["BPO Services", "Retail", "Logistics", "Tech Solutions", "Facility Mgmt", "Healthcare", "Finserv", "Electricals", "Infotech", "Hospitality", "Pharma Distributors", "E-commerce Ops"];
const employers: Site[] = [];
for (let i = 0; i < 150; i++) {
  const d = pick(DISTRICTS.slice(0, 20));
  const name = `${pick(EMP_A)} ${pick(EMP_B)}${chance(0.3) ? " Pvt Ltd" : ""}`;
  if (employers.some((e) => e.name === name)) continue;
  employers.push({ id: `EMP-${pad(employers.length + 1, 4)}`, kind: "employer", name, district: d.name, city: d.villages[0] });
}
sites.push(...employers);

const COLLEGES = ["Govt Degree College", "Govt Junior College", "SR Degree College", "Vivekananda Degree College", "Aurora Degree College", "Kakatiya Govt College", "Andhra Mahila Sabha College", "St. Ann's College for Women", "Nizam College", "Badruka College", "Pragathi Mahavidyalaya"];

const SKILL_COURSES = ["Customer Relationship Mgmt", "Retail Sales Associate", "Data Entry Operator", "Tally & GST", "Electrician (Domestic)", "Beauty & Wellness", "Field Technician (AC/Refrigeration)", "Spoken English & Workplace Readiness"];
const WIT_COURSES = ["Web Development", "ITeS", "Soft Skills"];

interface BatchRef { id: string; program: string; siteId: string; course: string; startDate: string; endDate: string; capacity: number; status: string }
const batches: BatchRef[] = [];
const batchIndex = new Map<string, BatchRef[]>(); // `${siteId}|${course}` -> batches sorted by start

function addDays(iso: string, d: number) {
  const t = new Date(iso + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + d);
  return t.toISOString().slice(0, 10);
}
function quarterStarts(): string[] {
  const out: string[] = [];
  for (let y = 2018; y <= 2027; y++) for (const m of ["01", "04", "07", "10"]) out.push(`${y}-${m}-0${int(2, 9)}`);
  return out.filter((d) => d <= "2027-03-31");
}
for (const c of centres) {
  const courses = SKILL_COURSES.filter(() => chance(0.55));
  if (!courses.length) courses.push(SKILL_COURSES[0]);
  for (const course of courses) {
    const list: BatchRef[] = [];
    for (const start of quarterStarts()) {
      const yy = start.slice(2, 4);
      const q = Math.floor((Number(start.slice(5, 7)) - 1) / 3) + 1;
      const code = course.split(/[^A-Za-z]+/).filter(Boolean).map((w) => w[0]).join("").toUpperCase().slice(0, 3);
      const b: BatchRef = {
        id: `NSK-${c.id.slice(4)}-${code}-${yy}Q${q}`,
        program: "SKILLS",
        siteId: c.id,
        course,
        startDate: start,
        endDate: addDays(start, int(60, 100)),
        capacity: pick([25, 30, 30, 35, 40]),
        status: "",
      };
      list.push(b);
    }
    batchIndex.set(`${c.id}|${course}`, list);
    batches.push(...list);
  }
}
for (const h of witHubs) {
  for (const course of WIT_COURSES) {
    const list: BatchRef[] = [];
    for (const start of quarterStarts().filter((d) => d >= "2019-01-01")) {
      const yy = start.slice(2, 4);
      const q = Math.floor((Number(start.slice(5, 7)) - 1) / 3) + 1;
      list.push({
        id: `WIT-${h.id.slice(4)}-${course === "Web Development" ? "WD" : course === "ITeS" ? "IT" : "SS"}-${yy}Q${q}`,
        program: "WIT",
        siteId: h.id,
        course,
        startDate: start,
        endDate: addDays(start, course === "Soft Skills" ? 45 : int(100, 130)),
        capacity: pick([40, 50, 60]),
        status: "",
      });
    }
    batchIndex.set(`${h.id}|${course}`, list);
    batches.push(...list);
  }
}
const todayIso = TODAY.toISOString().slice(0, 10);
for (const b of batches) b.status = b.startDate > todayIso ? "upcoming" : b.endDate < todayIso ? "completed" : "running";

function batchFor(siteId: string, course: string, onOrAfter: string): BatchRef | null {
  const list = batchIndex.get(`${siteId}|${course}`);
  if (!list) return null;
  return list.find((b) => b.startDate >= onOrAfter) ?? null;
}

/* ------------------------------------------------------------------ the simulation */

interface Household { surname: string; muslim: boolean; fatherFirst: string; guardianPhone: string; district: District; village: string }
interface Person {
  pid: number;
  gender: "F" | "M" | "O";
  given: string;
  surname: string;
  household: Household | null;
  dob: string;
  district: District;
  village: string;
  phones: string[]; // own phones over time
  email: string | null;
  education: { level: string; status: string; degree?: string; passoutYear?: number; institution?: string };
  married: boolean;
  disability: boolean;
  // program histories
  school?: { siteId: string; studentId: string; admissionYear: number; currentClass: number; status: string; passoutYear?: number; hallTicket?: string; attendance: number; baseline: number; endline?: number; labSessions: number };
  skills: { candidateId: string; enrollmentNo: string; centre: Site; course: string; batch: BatchRef; status: string; attendance: number; result: string; certified: boolean; dropReason?: string; phoneAtTime: string | null; duplicateReg?: boolean }[];
  wit?: { regId: string; hub: Site; course: string; batch: BatchRef; status: string; certificate?: string; placedCompany?: string; phoneAtTime: string | null };
  hiring?: { id: string; source: string; registeredOn: string; employer?: Site; role?: string; salary?: number; joiningDate?: string; status: string; r90?: string; r180?: string; r365?: string; phoneAtTime: string | null; surnameAtTime: string };
  helplineCalls: { callId: string; date: string; callerType: string; category: string; counsellor: string; followUp: boolean; className?: string }[];
  shouldRefer: string[]; // rule ids the generator expects the reach-out engine to raise
}

const people: Person[] = [];
const usedPhones = new Set<string>();
function newPhone(): string {
  for (;;) {
    const p = `${pick(["6", "7", "8", "9", "9", "9"])}${pad(int(0, 999999999), 9)}`;
    if (!usedPhones.has(p)) {
      usedPhones.add(p);
      return p;
    }
  }
}
function dobFromYear(y: number): string {
  const m = int(1, 12);
  const d = int(1, m === 2 ? 28 : 30);
  return `${y}-${pad(m, 2)}-${pad(d, 2)}`;
}
function makeHousehold(district: District): Household {
  const muslim = chance(0.12);
  return {
    surname: muslim ? pick(MUSLIM_SURNAMES) : pick(TELUGU_SURNAMES),
    muslim,
    fatherFirst: muslim ? pick(["Mohammed Yousuf", "Syed Khaja", "Abdul Kareem", "Shaik Mahaboob", "Mohammed Ghouse"]) : pick(TELUGU_MALE.filter((n) => !n.includes(" "))),
    guardianPhone: newPhone(),
    district,
    village: pick(district.villages),
  };
}
function givenName(g: "F" | "M" | "O", muslim: boolean): string {
  if (muslim) return g === "F" ? pick(MUSLIM_FEMALE) : pick(MUSLIM_MALE).split(" ").slice(-1)[0];
  return g === "F" ? pick(TELUGU_FEMALE) : pick(TELUGU_MALE);
}
function newPerson(partial: Partial<Person> & Pick<Person, "gender" | "given" | "surname" | "dob" | "district" | "village">): Person {
  const p: Person = {
    pid: people.length + 1,
    household: null,
    phones: [],
    email: null,
    education: { level: "class_10", status: "completed" },
    married: false,
    disability: chance(0.025),
    skills: [],
    helplineCalls: [],
    shouldRefer: [],
    ...partial,
  };
  people.push(p);
  return p;
}
const year = (iso: string) => Number(iso.slice(0, 4));
const ageAt = (dob: string, iso: string) => {
  const a = new Date(dob + "T00:00:00Z");
  const b = new Date(iso + "T00:00:00Z");
  let x = b.getUTCFullYear() - a.getUTCFullYear();
  if (b.getUTCMonth() < a.getUTCMonth() || (b.getUTCMonth() === a.getUTCMonth() && b.getUTCDate() < a.getUTCDate())) x--;
  return x;
};
function emailFor(given: string, surname: string) {
  const g = given.toLowerCase().replace(/[^a-z]/g, "");
  const s = surname.toLowerCase().replace(/[^a-z]/g, "");
  return `${pick([`${g}.${s}`, `${g}${s}`, `${s}${g}`, `${g}${int(1, 99)}`])}${int(1, 999)}@${pick(["gmail.com", "gmail.com", "gmail.com", "yahoo.co.in", "outlook.com"])}`;
}

// ---- A. school-adoption students (households, siblings, twins)
const schoolTarget = Math.round(N_PEOPLE * 0.46);
let sapSeq = 1;
while (people.filter((p) => p.school).length < schoolTarget) {
  const school = pick(schools);
  const district = DISTRICTS.find((d) => d.name === school.district)!;
  const hh = makeHousehold(district);
  hh.village = school.city;
  const kids = pick([1, 1, 2, 2, 2, 3]);
  let by = int(2002, 2014);
  const usedGiven = new Set<string>();
  for (let k = 0; k < kids; k++) {
    const twin = k > 0 && chance(0.04);
    if (k > 0 && !twin) by = Math.min(2014, by + int(1, 3));
    const g: "F" | "M" = chance(0.5) ? "F" : "M";
    const dob = twin ? people[people.length - 1].dob : dobFromYear(by);
    const class6Year = year(dob) + 11 + (chance(0.15) ? 1 : 0);
    const admissionYear = Math.max(2017, class6Year);
    const classIn2026 = 2026 - class6Year + 6;
    if (classIn2026 < 6) continue;
    let given = givenName(g, hh.muslim);
    for (let t = 0; t < 20 && usedGiven.has(given.split(" ")[0]); t++) given = givenName(g, hh.muslim);
    usedGiven.add(given.split(" ")[0]);
    const p = newPerson({ gender: g, given, surname: hh.surname, dob, district, village: hh.village, household: hh });
    let status = classIn2026 > 10 ? "passed_out" : "studying";
    let currentClass = Math.min(10, classIn2026);
    const firstClass = Math.max(6, 2017 - class6Year + 6);
    if (firstClass > 10) {
      people.pop();
      continue;
    }
    if (chance(0.1)) {
      status = "discontinued";
      currentClass = int(firstClass, Math.min(10, currentClass));
    }
    const passoutYear = status === "passed_out" ? class6Year + 5 : undefined;
    p.school = {
      siteId: school.id,
      studentId: `SAP-${school.id.slice(-5)}-${pad(sapSeq++, 6)}`,
      admissionYear,
      currentClass,
      status,
      passoutYear,
      hallTicket: status === "passed_out" && chance(0.7) ? `${String(passoutYear).slice(2)}${pad(int(10, 33), 2)}${pad(int(100000, 999999), 6)}` : undefined,
      attendance: status === "studying" && chance(0.12) ? int(35, 59) : int(62, 98),
      baseline: int(18, 70),
      endline: status !== "studying" || currentClass > firstClass ? int(30, 92) : undefined,
      labSessions: int(4, 60),
    };
    if (status === "passed_out") {
      // what happened after Class 10
      if (chance(0.62)) {
        p.education = { level: "class_12", status: passoutYear! + 2 <= 2026 ? "completed" : "studying", passoutYear: passoutYear! + 2, institution: `${pick(COLLEGES)}, ${hh.village}` };
        if (p.education.status === "completed" && chance(0.5)) {
          const degPass = passoutYear! + 5;
          const degree = g === "F" ? pick(["B.Sc", "B.Com", "BCA", "B.Tech", "B.Sc", "B.A"]) : pick(["B.Com", "B.Sc", "B.A", "B.Tech", "BBA"]);
          p.education = { level: "graduate", status: degPass <= 2026 ? "completed" : "studying", degree, passoutYear: degPass, institution: `${pick(COLLEGES)}, ${hh.village}` };
        }
      } else p.education = { level: "class_10", status: "completed", passoutYear };
    } else if (status === "discontinued") p.education = { level: `class_${currentClass}`, status: "dropped" };
    else p.education = { level: `class_${currentClass}`, status: "studying" };
    if (ageAt(dob, todayIso) >= 17) p.phones.push(newPhone());
    if (ageAt(dob, todayIso) >= 19 && chance(0.55)) p.email = emailFor(p.given, p.surname);
  }
}

// ---- B..D. people who come straight to skilling / WIT / hiring (no school record)
function directAdult(byLo: number, byHi: number, female?: boolean): Person {
  const district = chance(0.75) ? pick(DISTRICTS.slice(0, 14)) : pick(DISTRICTS.slice(14));
  const muslim = chance(0.1);
  const g: "F" | "M" | "O" = female ? "F" : chance(0.012) ? "O" : chance(0.45) ? "F" : "M";
  const p = newPerson({
    gender: g,
    given: givenName(g === "O" ? (chance(0.5) ? "F" : "M") : g, muslim),
    surname: muslim ? pick(MUSLIM_SURNAMES) : pick(TELUGU_SURNAMES),
    dob: dobFromYear(int(byLo, byHi)),
    district,
    village: pick(district.villages),
  });
  p.household = { surname: p.surname, muslim, fatherFirst: muslim ? "Mohammed Yousuf" : pick(TELUGU_MALE.filter((n) => !n.includes(" "))), guardianPhone: newPhone(), district, village: p.village };
  p.phones.push(newPhone());
  if (chance(0.6)) p.email = emailFor(p.given, p.surname);
  return p;
}
for (let i = 0; i < Math.round(N_PEOPLE * 0.22); i++) {
  const p = directAdult(1991, 2007);
  const r = rand();
  p.education =
    r < 0.35 ? { level: "class_10", status: "completed", passoutYear: year(p.dob) + 16 }
    : r < 0.65 ? { level: "class_12", status: "completed", passoutYear: year(p.dob) + 18 }
    : r < 0.78 ? { level: "diploma", status: "completed", passoutYear: year(p.dob) + 19 }
    : { level: "graduate", status: "completed", degree: pick(["B.Com", "B.A", "B.Sc", "BBA"]), passoutYear: year(p.dob) + 21 };
  (p as Person & { directTo?: string }).directTo = "SKILLS";
}
for (let i = 0; i < Math.round(N_PEOPLE * 0.12); i++) {
  const p = directAdult(1997, 2005, true);
  const pass = Math.min(2026, year(p.dob) + 21 + int(0, 1));
  p.education = { level: chance(0.12) ? "postgraduate" : "graduate", status: pass <= 2026 ? "completed" : "studying", degree: pick(["B.Sc", "B.Tech", "BCA", "B.Com", "MCA", "M.Sc", "B.Tech"]), passoutYear: pass, institution: pick(COLLEGES) };
  (p as Person & { directTo?: string }).directTo = "WIT";
}
for (let i = 0; i < Math.round(N_PEOPLE * 0.12); i++) {
  const p = directAdult(1995, 2005);
  p.education = chance(0.6)
    ? { level: "graduate", status: "completed", degree: pick(["B.Com", "B.Sc", "B.A", "B.Tech", "BBA"]), passoutYear: year(p.dob) + 21, institution: pick(COLLEGES) }
    : { level: "class_12", status: "completed", passoutYear: year(p.dob) + 18 };
  (p as Person & { directTo?: string }).directTo = "HIRING";
}

// ---- program journeys
let nskSeq = 1;
let shkSeq = 1;
let ihSeq = 30000;
function enrolSkills(p: Person, from: string, dupReg = false) {
  const local = centres.filter((c) => DISTRICTS.find((d) => d.name === c.district)?.old === p.district.old);
  const centre = local.length && chance(0.85) ? pick(local) : pick(centres);
  const courses = SKILL_COURSES.filter((c) => batchIndex.has(`${centre.id}|${c}`));
  const course = pick(courses.filter((c) => !(p.gender === "M" && c === "Beauty & Wellness")).length ? courses.filter((c) => !(p.gender === "M" && c === "Beauty & Wellness")) : courses);
  const batch = batchFor(centre.id, course, from);
  if (!batch) return null;
  const yy = batch.startDate.slice(2, 4);
  let status: string;
  if (batch.startDate > todayIso) status = "Registered";
  else if (batch.endDate > todayIso) status = "Ongoing";
  else status = chance(0.76) ? "Completed" : "Dropped";
  const certified = status === "Completed" && chance(0.86);
  const e = {
    candidateId: `NSK/${centre.id.slice(4)}/${yy}/${pad(nskSeq++, 5)}`,
    enrollmentNo: `ENR${yy}${pad(int(10000, 99999), 5)}${pad(nskSeq, 4)}`,
    centre,
    course,
    batch,
    status,
    attendance: status === "Dropped" ? int(15, 55) : int(68, 99),
    result: status === "Completed" ? (certified ? "Pass" : pick(["Fail", "Absent"])) : "",
    certified,
    dropReason: status === "Dropped" ? pick(["Got a job", "Family reasons", "Marriage", "Moved city", "Health", "", "", "Not interested"]) : undefined,
    phoneAtTime: p.phones[p.phones.length - 1] ?? null,
    duplicateReg: dupReg,
  };
  p.skills.push(e);
  return e;
}
function enrolWit(p: Person, from: string) {
  const local = witHubs.find((h) => DISTRICTS.find((d) => d.name === h.district)?.old === p.district.old);
  const hub = local && chance(0.7) ? local : pick(witHubs);
  const course = pick(["Web Development", "ITeS", "ITeS", "Soft Skills"]);
  const batch = batchFor(hub.id, course, from);
  if (!batch) return null;
  let status: string;
  if (batch.startDate > todayIso) status = "Enrolled";
  else if (batch.endDate > todayIso) status = "In Progress";
  else status = chance(0.8) ? "Completed" : "Dropped";
  p.wit = {
    regId: `SHK-${batch.startDate.slice(2, 4)}-${pad(shkSeq++, 6)}`,
    hub,
    course,
    batch,
    status,
    certificate: status === "Completed" && chance(0.9) ? `NIR/WIT/${batch.startDate.slice(0, 4)}/${pad(int(1, 99999), 5)}` : undefined,
    phoneAtTime: p.phones[p.phones.length - 1] ?? null,
  };
  if (p.wit.certificate && chance(0.4)) {
    p.wit.placedCompany = pick(employers).name;
    p.wit.status = "Placed";
  }
  return p.wit;
}
function enrolHiring(p: Person, from: string, source: string) {
  if (from > todayIso) return;
  if (chance(0.25)) p.phones.push(newPhone()); // new SIM by the time they look for work
  let surnameAtTime = p.surname;
  if (p.gender === "F" && ageAt(p.dob, from) >= 23 && chance(0.35)) {
    p.married = true;
    surnameAtTime = pick(HUSBAND_SURNAMES.filter((s) => s !== p.surname));
  }
  const h: NonNullable<Person["hiring"]> = { id: `IHJS-${pad(ihSeq++, 7)}`, source, registeredOn: from, status: "Registered", phoneAtTime: p.phones[p.phones.length - 1] ?? null, surnameAtTime };
  if (chance(0.66)) {
    const join = addDays(from, int(10, 75));
    if (join <= todayIso) {
      h.employer = pick(employers);
      h.role = pick(["Customer Support Associate", "Retail Associate", "Data Entry Operator", "Field Technician", "Accounts Assistant", "Junior Web Developer", "Process Associate", "Store Associate", "Electrician", "Beautician"]);
      h.salary = pick([11000, 12000, 12500, 13000, 14000, 15000, 16000, 18000, 21000]);
      h.joiningDate = join;
      h.status = "Joined";
      const d90 = addDays(join, 90);
      const d180 = addDays(join, 180);
      const d365 = addDays(join, 365);
      h.r90 = d90 <= todayIso ? (chance(0.22) ? "Left" : "Active") : undefined;
      h.r180 = h.r90 === "Active" && d180 <= todayIso ? (chance(0.12) ? "Left" : "Active") : h.r90 === "Left" ? "Left" : undefined;
      h.r365 = h.r180 === "Active" && d365 <= todayIso ? (chance(0.1) ? "Left" : "Active") : h.r180 === "Left" ? "Left" : undefined;
    }
  } else if (chance(0.2)) h.status = "Offer Declined";
  p.hiring = h;
}

for (const p of people) {
  const directTo = (p as Person & { directTo?: string }).directTo;
  const adultOn = addDays(p.dob, 18 * 365 + 5);
  if (p.school) {
    if (p.school.status === "passed_out") {
      // skilling after school (or after college)
      const ready = p.education.level === "graduate" && p.education.passoutYear ? `${p.education.passoutYear}-06-15` : addDays(adultOn, int(0, 900));
      const graduateWoman = p.gender === "F" && p.education.level === "graduate" && p.education.status === "completed";
      if (graduateWoman && chance(0.45)) enrolWit(p, `${p.education.passoutYear}-${pick(["06", "07", "09", "10"])}-01`);
      else if (ready >= "2018-01-01" && ready <= todayIso && chance(0.36)) enrolSkills(p, ready);
    } else if (p.school.status === "discontinued" && ageAt(p.dob, todayIso) >= 18 && chance(0.25)) {
      enrolSkills(p, addDays(adultOn, int(30, 400)));
    }
  } else if (directTo === "SKILLS") {
    const from = addDays(`${Math.max(2018, year(p.dob) + int(18, 24))}-01-01`, int(0, 330));
    if (from <= "2027-02-28") enrolSkills(p, from);
  } else if (directTo === "WIT") {
    enrolWit(p, `${Math.max(2019, p.education.passoutYear ?? 2022)}-${pick(["06", "08", "10", "12"])}-01`);
  } else if (directTo === "HIRING") {
    const from = addDays(`${Math.max(2019, year(p.dob) + int(20, 24))}-01-01`, int(0, 330));
    enrolHiring(p, from, chance(0.5) ? "College drive" : "Walk-in");
  }
  // second course for some
  if (p.skills.length && p.skills[0].status === "Dropped" && chance(0.3)) enrolSkills(p, addDays(p.skills[0].batch.endDate, int(30, 300)));
  else if (p.skills.length && p.skills[0].status === "Completed" && chance(0.07)) enrolSkills(p, addDays(p.skills[0].batch.endDate, int(30, 300)));
  // re-registration in the same portal under a new candidate ID (and usually a new phone)
  if (p.skills.length && chance(0.035)) {
    if (chance(0.7)) p.phones.push(newPhone());
    const e = enrolSkills(p, addDays(p.skills[p.skills.length - 1].batch.endDate, int(20, 200)), true);
    void e;
  }
  // to Impact Hiring after certification
  const certified = p.skills.find((s) => s.certified) ?? (p.wit?.certificate && !p.wit.placedCompany ? p.wit : null);
  if (certified && !p.hiring && chance(0.58)) {
    const end = "batch" in certified ? certified.batch.endDate : todayIso;
    enrolHiring(p, addDays(end, int(3, 60)), p.wit && certified === p.wit ? "Women in Tech" : "Nirmaan Skill Centre");
  }
  // re-skilling after leaving a job
  if (p.hiring?.r90 === "Left" && chance(0.15)) enrolSkills(p, addDays(p.hiring.joiningDate!, int(120, 300)));
}

// ---- E. Vidya Helpline: students and parents calling for career guidance
let vhlSeq = 1;
const COUNSELLORS = ["Swapna", "Rehana", "Kiran", "Madhavi", "Anand", "Pallavi", "Srikanth"];
const CATEGORIES = ["Options after 10th", "Options after Inter", "Skilling courses", "Job search", "Scholarships", "Exam stress", "Polytechnic / ITI admission"];
for (const p of people) {
  const inSchoolWindow = p.school && (p.school.currentClass >= 9 || p.school.status === "passed_out");
  if ((inSchoolWindow && chance(0.22)) || (!p.school && p.skills.length === 0 && !p.wit && chance(0.03))) {
    const n = chance(0.2) ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const date = `${pick(["2025", "2025", "2026", "2026", "2026"])}-${pad(int(1, 12), 2)}-${pad(int(1, 28), 2)}`;
      if (date > todayIso) continue;
      p.helplineCalls.push({
        callId: `VHL-${date.slice(2, 4)}${date.slice(5, 7)}-${pad(vhlSeq++, 5)}`,
        date,
        callerType: p.school && ageAt(p.dob, date) < 17 ? (chance(0.55) ? "Parent" : "Student") : "Student",
        category: p.school?.status === "studying" ? pick(["Options after 10th", "Exam stress", "Scholarships", "Polytechnic / ITI admission"]) : pick(["Skilling courses", "Job search", "Options after Inter", "Skilling courses"]),
        counsellor: pick(COUNSELLORS),
        followUp: chance(0.4),
        className: p.school ? `Class ${p.school.currentClass}` : undefined,
      });
    }
  }
}
const helplineOnly = Math.round(N_PEOPLE * 0.04);
for (let i = 0; i < helplineOnly; i++) {
  const district = pick(SCHOOL_DISTRICTS);
  const g: "F" | "M" = chance(0.5) ? "F" : "M";
  const muslim = chance(0.1);
  const p = newPerson({ gender: g, given: givenName(g, muslim), surname: muslim ? pick(MUSLIM_SURNAMES) : pick(TELUGU_SURNAMES), dob: dobFromYear(int(2006, 2011)), district, village: pick(district.villages) });
  p.household = { surname: p.surname, muslim, fatherFirst: pick(TELUGU_MALE.filter((n) => !n.includes(" "))), guardianPhone: newPhone(), district, village: p.village };
  const cls = Math.min(12, 2026 - year(p.dob) - 5);
  p.education = cls > 10 ? { level: "class_12", status: "studying" } : { level: `class_${cls}`, status: "studying" };
  const date = `${pick(["2025", "2026"])}-${pad(int(1, 11), 2)}-${pad(int(1, 28), 2)}`;
  p.helplineCalls.push({ callId: `VHL-${date.slice(2, 4)}${date.slice(5, 7)}-${pad(vhlSeq++, 5)}`, date, callerType: pick(["Parent", "Student"]), category: pick(CATEGORIES), counsellor: pick(COUNSELLORS), followUp: chance(0.3), className: cls > 10 ? "Inter 1st yr" : `Class ${cls}` });
}

// ---- what the reach-out engine should find (ground truth for its recall)
for (const p of people) {
  const age = ageAt(p.dob, todayIso);
  const inSkilling = p.skills.length > 0 || !!p.wit;
  if (p.school?.status === "passed_out" && !inSkilling && !p.hiring && age >= 17 && age <= 35) p.shouldRefer.push("R-SCH-SKL");
  if (p.gender === "F" && (p.education.level === "graduate" || p.education.level === "postgraduate") && !p.wit && p.education.passoutYear && p.education.passoutYear >= 2023 && age <= 27) p.shouldRefer.push("R-GRAD-WIT");
  const cert = p.skills.some((s) => s.certified) || !!p.wit?.certificate;
  if (cert && !p.hiring && !p.wit?.placedCompany) p.shouldRefer.push("R-CERT-HIR");
  if (p.hiring?.r90 === "Left" || p.hiring?.r180 === "Left") p.shouldRefer.push("R-HIR-LEFT");
}

/* ------------------------------------------------------------------ portal views (with each portal's mistakes) */

function typo(s: string): string {
  if (s.length < 5 || !chance(0.035)) return s;
  const i = int(1, s.length - 2);
  return chance(0.5) ? s.slice(0, i) + s.slice(i + 1) : s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2);
}
function variant(word: string): string {
  const v = VARIANTS[word];
  return v && chance(0.4) ? pick(v) : word;
}
function variantName(n: string) {
  return n.split(" ").map(variant).join(" ");
}
function fmtDob(iso: string, style: "dmy" | "iso" | "dmon" | "dmy-dash", swapP: number): string {
  let [y, m, d] = iso.split("-");
  if (chance(swapP) && Number(d) <= 12 && d !== m) [m, d] = [d, m];
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m) - 1];
  if (style === "iso") return `${y}-${m}-${d}`;
  if (style === "dmon") return `${d}-${mon}-${y}`;
  if (style === "dmy-dash") return `${d}-${m}-${y}`;
  return `${d}/${m}/${y}`;
}
const truth: Record<string, number> = {};

// ---- School Adoption master sheet
const schoolRows: Record<string, unknown>[] = [];
for (const p of people) {
  if (!p.school) continue;
  const s = p.school;
  const school = schools.find((x) => x.id === s.siteId)!;
  const given = variantName(p.given);
  let name: string;
  const r = rand();
  if (r < 0.5) name = `${p.surname[0]}. ${given}`; // K. Ravi Kumar (Telugu initial convention)
  else if (r < 0.75) name = `${given} ${p.surname[0]}`;
  else name = `${given} ${p.surname}`;
  if (chance(0.03) && given.split(" ").every((w) => TELUGU_SCRIPT[w])) name = given.split(" ").map((w) => TELUGU_SCRIPT[w]).join(" ");
  const dobCell = chance(0.03) ? "" : chance(0.02) ? `01/01/${p.dob.slice(0, 4)}` : fmtDob(p.dob, "dmy", 0.06);
  schoolRows.push({
    "Student ID": s.studentId,
    "Student Name": typo(name),
    Gender: p.gender === "F" ? pick(["Girl", "G", "F"]) : pick(["Boy", "B", "M"]),
    "Date of Birth": dobCell,
    "Father / Guardian Name": `${p.household!.fatherFirst}${chance(0.5) ? ` ${p.surname}` : ""}`,
    "Parent Mobile": chance(0.04) ? "" : chance(0.3) ? `+91 ${p.household!.guardianPhone}` : p.household!.guardianPhone,
    "School UDISE": school.id,
    "School Name": school.name,
    Village: p.village,
    District: chance(0.3) ? p.district.old : p.district.name,
    "Admission Year": s.admissionYear,
    "Current / Last Class": chance(0.5) ? `Class ${s.currentClass}` : `${s.currentClass}th`,
    Status: s.status === "passed_out" ? "Passed out" : s.status === "discontinued" ? pick(["Discontinued", "TC issued"]) : "Studying",
    "SSC Year": s.passoutYear ?? "",
    "SSC Hall Ticket": s.hallTicket ?? "",
    "Attendance %": s.attendance,
    "Baseline Score": s.baseline,
    "Endline Score": s.endline ?? "",
    "Digital Lab Sessions": s.labSessions,
  });
  truth[`SCHOOL:${s.studentId}`] = p.pid;
}
schoolRows.push(
  { "Student ID": "SAP-TEST-000001", "Student Name": "TEST STUDENT", Gender: "B", "Date of Birth": "01/01/2010", "Father / Guardian Name": "TEST", "Parent Mobile": "9999999999", "School UDISE": schools[0].id, "School Name": schools[0].name, Village: "", District: "", "Admission Year": 2024, "Current / Last Class": "Class 8", Status: "Studying" },
);

// ---- Learning Platform / Women in Tech (shiksha)
const shikshaRows: Record<string, unknown>[] = [];
for (const p of people) {
  if (!p.wit) continue;
  const w = p.wit;
  const given = variantName(p.given);
  const income = pick([60000, 84000, 96000, 120000, 150000, 180000, 240000]);
  shikshaRows.push({
    registration_id: w.regId,
    first_name: typo(given),
    last_name: chance(0.15) ? p.surname[0] : p.surname,
    gender: "Female",
    date_of_birth: chance(0.02) ? "" : fmtDob(p.dob, "iso", 0.02),
    mobile: w.phoneAtTime ?? "",
    email: p.email ?? "",
    guardian_first_name: p.household?.fatherFirst ?? "",
    guardian_last_name: p.surname,
    guardian_relation: "Father",
    guardian_mobile: p.household?.guardianPhone ?? "",
    family_members: int(3, 7),
    annual_income: chance(0.4) ? `${(income / 100000).toFixed(1)} lakh` : income,
    languages_known: pick(["Telugu, English", "Telugu, Hindi, English", "Urdu, Telugu, English", "Telugu"]),
    qualification: p.education.degree ? `${p.education.degree}${chance(0.4) ? pick([" Computers", " (MPCs)", " - CSE", " Electronics", " (MSCs)"]) : ""}` : "",
    qualification_status: p.education.status === "studying" ? "Final year" : "Completed",
    passout_year: p.education.passoutYear ?? "",
    college: p.education.institution ?? pick(COLLEGES),
    city: p.village,
    district: p.district.name,
    pincode: `5${int(0, 3)}${pad(int(0, 9999), 4)}`,
    course: w.course,
    batch_code: w.batch.id,
    enrolled_on: w.batch.startDate,
    status: w.status,
    certificate_no: w.certificate ?? "",
    placed_company: w.placedCompany ?? "",
  });
  truth[`WIT:${w.regId}`] = p.pid;
}

// ---- Skill centres MIS export
const skillRows: Record<string, unknown>[] = [];
const QUAL_LABEL: Record<string, string[]> = {
  class_6: ["6th"], class_7: ["7th"], class_8: ["8th Pass"], class_9: ["9th"], class_10: ["10th Pass", "SSC", "10th"],
  class_12: ["Inter", "Intermediate", "12th Pass"], diploma: ["ITI", "Diploma"], graduate: ["Degree", "B.Com", "B.A", "B.Sc"], postgraduate: ["PG"],
};
for (const p of people) {
  for (const e of p.skills) {
    const given = variantName(p.given);
    const name = chance(0.8) ? `${given} ${p.surname}` : `${p.surname} ${given}`;
    const dobCell = chance(0.02) ? `${ageAt(p.dob, e.batch.startDate)} yrs` : chance(0.02) ? "" : fmtDob(p.dob, "dmy-dash", 0.04);
    const qual = p.education.level === "graduate" && p.education.degree ? p.education.degree : pick(QUAL_LABEL[p.education.level] ?? ["10th Pass"]);
    skillRows.push({
      "Candidate ID": e.candidateId,
      "Enrollment No": e.enrollmentNo,
      "Candidate Name": typo(name),
      Sex: p.gender === "O" ? "T" : p.gender,
      DOB: dobCell,
      "Mobile No": e.phoneAtTime ?? "",
      "Alternate No": chance(0.6) ? p.household?.guardianPhone ?? "" : "",
      "Father Name": chance(0.85) ? p.household?.fatherFirst ?? "" : "",
      Qualification: qual,
      Centre: e.centre.name,
      "Centre City": e.centre.city,
      District: p.district.name,
      Course: e.course,
      Batch: e.batch.id,
      "Batch Start": e.batch.startDate,
      "Batch End": e.batch.endDate,
      "Attendance %": e.status === "Registered" ? "" : e.attendance,
      "Assessment Result": e.result,
      Certified: e.certified ? "Y" : "N",
      Status: e.status,
      "Dropout Reason": e.dropReason ?? "",
      PwD: p.disability ? "Yes" : "No",
    });
    truth[`SKILLS:${e.candidateId}`] = p.pid;
  }
}
skillRows.push({ "Candidate ID": "NSK/TST/24/00000", "Enrollment No": "ENRTEST", "Candidate Name": "TEST CANDIDATE", Sex: "M", DOB: "01-01-2000", "Mobile No": "9999999999", Centre: centres[0].name, Course: SKILL_COURSES[0], Status: "Registered" });
// one centre exported twice (the classic double import)
const dupCentre = centres[3].name;
const dupRows = skillRows.filter((r) => r.Centre === dupCentre);
skillRows.push(...dupRows.map((r) => ({ ...r })));

// ---- Impact Hiring CRM (JSON API export)
const hiringRows: Record<string, unknown>[] = [];
for (const p of people) {
  if (!p.hiring) continue;
  const h = p.hiring;
  const ssc = p.school?.hallTicket && chance(0.6) ? p.school.hallTicket : null;
  hiringRows.push({
    jobseekerId: h.id,
    fullNameAsPerSSC: typo(`${h.surnameAtTime} ${variantName(p.given)}`).toUpperCase(),
    mobile: h.phoneAtTime ? (chance(0.5) ? `+91-${h.phoneAtTime}` : `0${h.phoneAtTime}`) : null,
    email: p.email,
    dob: chance(0.02) ? null : fmtDob(p.dob, "dmon", 0.01),
    gender: p.gender === "F" ? "Female" : p.gender === "M" ? "Male" : "Other",
    sscHallTicketNo: ssc,
    qualification: p.education.degree ?? (p.education.level === "class_12" ? "Intermediate" : p.education.level === "diploma" ? "ITI / Diploma" : "SSC"),
    yearOfPassing: p.education.passoutYear && chance(0.92) ? p.education.passoutYear : null,
    institution: p.education.institution ?? null,
    district: p.district.name,
    sourceProgram: h.source,
    registeredOn: h.registeredOn,
    placement: h.employer
      ? { employer: h.employer.name, employerId: h.employer.id, role: h.role, monthlySalary: h.salary, joiningDate: h.joiningDate, status: h.status, retention: { day90: h.r90 ?? null, day180: h.r180 ?? null, day365: h.r365 ?? null } }
      : { status: h.status },
  });
  truth[`HIRING:${h.id}`] = p.pid;
}

// ---- Vidya Helpline call log (two files: the column name changed on 2026-04-02)
const helplineOld: Record<string, unknown>[] = [];
const helplineNew: Record<string, unknown>[] = [];
for (const p of people) {
  for (const c of p.helplineCalls) {
    const phone = c.callerType === "Parent" ? p.household?.guardianPhone ?? p.phones[0] : p.phones[p.phones.length - 1] ?? p.household?.guardianPhone;
    const base = {
      call_id: c.callId,
      call_date: c.date,
      caller_type: c.callerType,
      student_name: chance(0.08) ? "" : `${variantName(p.given)}${chance(0.5) ? ` ${p.surname}` : ""}`,
      student_class: c.className ?? "",
      school: p.school ? schools.find((s) => s.id === p.school!.siteId)!.name : "",
      district: p.district.name,
      query_category: c.category,
      counsellor: c.counsellor,
      follow_up_required: c.followUp ? "Yes" : "No",
    };
    if (c.date < "2026-04-02") helplineOld.push({ ...base, caller_mobile: phone });
    else helplineNew.push({ ...base, contact_no: phone });
    truth[`HELPLINE:${c.callId}`] = p.pid;
  }
}

/* ------------------------------------------------------------------ bulk-upload sample (Nirmaan One template) */

const sampleRows: Record<string, unknown>[] = [];
const upcomingSkills = batches.filter((b) => b.program === "SKILLS" && b.status === "upcoming");
const leavers = people.filter((p) => p.shouldRefer.includes("R-SCH-SKL")).slice(0, 90);
for (const p of leavers) {
  const b = pick(upcomingSkills);
  sampleRows.push({
    "Portal ID (old)": "",
    "Full Name": `${variantName(p.given)} ${p.surname}`,
    Gender: p.gender,
    "Date of Birth": fmtDob(p.dob, "dmy", 0),
    Mobile: p.phones[0] ?? "",
    "Guardian Name": p.household?.fatherFirst ?? "",
    "Guardian Mobile": p.household?.guardianPhone ?? "",
    Email: p.email ?? "",
    District: p.district.name,
    Education: p.education.level === "class_12" ? "Intermediate" : "10th Pass",
    "Program": "SKILLS",
    "Batch Code": b.id,
    Course: b.course,
  });
}
for (let i = 0; i < 70; i++) {
  const g: "F" | "M" = chance(0.5) ? "F" : "M";
  const d = pick(DISTRICTS.slice(0, 12));
  const b = pick(upcomingSkills);
  const by = int(1998, 2008);
  sampleRows.push({
    "Portal ID (old)": "",
    "Full Name": `${givenName(g, false)} ${pick(TELUGU_SURNAMES)}`,
    Gender: g,
    "Date of Birth": fmtDob(dobFromYear(by), "dmy", 0),
    Mobile: chance(0.9) ? newPhone() : "",
    "Guardian Name": pick(TELUGU_MALE),
    "Guardian Mobile": newPhone(),
    Email: "",
    District: d.name,
    Education: by > 2008 ? "9th" : pick(["10th Pass", "Intermediate", "ITI", "B.Com"]),
    Program: "SKILLS",
    "Batch Code": b.id,
    Course: b.course,
  });
}
// a few rows that must fail validation
sampleRows.push(
  { "Full Name": "Sai Teja Bandi", Gender: "M", "Date of Birth": "12/04/2012", Mobile: newPhone(), District: "Nalgonda", Education: "Class 8", Program: "SKILLS", "Batch Code": upcomingSkills[0].id, Course: upcomingSkills[0].course },
  { "Full Name": "Rajesh Kurra", Gender: "M", "Date of Birth": "05/09/1984", Mobile: newPhone(), District: "Warangal", Education: "10th Pass", Program: "SKILLS", "Batch Code": upcomingSkills[1].id, Course: upcomingSkills[1].course },
  { "Full Name": "", Gender: "F", "Date of Birth": "", Mobile: "12345", District: "", Education: "", Program: "SKILLS" },
);

/* ------------------------------------------------------------------ write everything */

async function writeXlsx(file: string, sheet: string, rows: Record<string, unknown>[]) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Nirmaan One datagen";
  const ws = wb.addWorksheet(sheet);
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  ws.columns = cols.map((c) => ({ header: c, key: c, width: Math.min(32, Math.max(10, c.length + 4)) }));
  ws.getRow(1).font = { bold: true };
  for (const r of rows) ws.addRow(r);
  await wb.xlsx.writeFile(file);
}
function writeCsv(file: string, rows: Record<string, unknown>[]) {
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  fs.writeFileSync(file, Papa.unparse(rows, { columns: cols }));
}

async function main() {
  for (const d of ["legacy", "samples", "reference", "_truth"]) fs.mkdirSync(path.join(OUT, d), { recursive: true });
  await writeXlsx(path.join(OUT, "legacy", "school_adoption_students.xlsx"), "Students", schoolRows);
  writeCsv(path.join(OUT, "legacy", "shiksha_registrations.csv"), shikshaRows);
  writeCsv(path.join(OUT, "legacy", "skill_centres_enrollments.csv"), skillRows);
  fs.writeFileSync(path.join(OUT, "legacy", "impact_hiring_jobseekers.json"), JSON.stringify({ exportedAt: "2026-12-01T06:00:00Z", count: hiringRows.length, jobseekers: hiringRows }, null, 1));
  writeCsv(path.join(OUT, "legacy", "vidya_helpline_calls_2025.csv"), helplineOld);
  writeCsv(path.join(OUT, "legacy", "vidya_helpline_calls_2026.csv"), helplineNew);
  await writeXlsx(path.join(OUT, "samples", "skills_applicants_jan2027.xlsx"), "Applicants", sampleRows);
  fs.writeFileSync(path.join(OUT, "reference", "sites.json"), JSON.stringify(sites, null, 1));
  fs.writeFileSync(path.join(OUT, "reference", "batches.json"), JSON.stringify(batches, null, 1));
  const shouldRefer: Record<string, number[]> = {};
  for (const p of people) for (const r of p.shouldRefer) (shouldRefer[r] ??= []).push(p.pid);
  fs.writeFileSync(path.join(OUT, "_truth", "truth.json"), JSON.stringify({ seed: SEED, people: people.length, records: truth, shouldRefer }));

  const n = (x: unknown[]) => x.length.toLocaleString("en-IN");
  console.log(`people simulated           ${n(people)}`);
  console.log(`school adoption rows       ${n(schoolRows)}`);
  console.log(`learning platform rows     ${n(shikshaRows)}`);
  console.log(`skill centre rows          ${n(skillRows)}  (incl. ${dupRows.length} double-exported)`);
  console.log(`impact hiring job seekers  ${n(hiringRows)}`);
  console.log(`helpline calls             ${n(helplineOld)} + ${n(helplineNew)} (held back)`);
  console.log(`sites / batches            ${n(sites)} / ${n(batches)}`);
  console.log(`bulk-upload sample rows    ${n(sampleRows)}`);
  for (const [k, v] of Object.entries(shouldRefer)) console.log(`should be reached (${k})  ${v.length}`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
