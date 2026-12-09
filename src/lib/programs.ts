import type { EligibilityRules } from "./eligibility";

export type ProgramCode = "SCHOOL" | "WIT" | "SKILLS" | "HIRING" | "HELPLINE";

export interface ProgramDef {
  code: ProgramCode;
  name: string;
  shortName: string;
  description: string;
  portalName: string;
  portalIdExample: string;
  stage: number;
  color: string;
  eligibility: EligibilityRules;
}

/**
 * Nirmaan's programs. Before Nirmaan One each ran its own portal with its own ID scheme
 * (shiksha.nirmaan.org, code.nirmaan.org, impacthiring.nirmaan.org, nirmaanskills.org ...).
 * Eligibility rules follow the public criteria on those portals where they exist.
 */
export const PROGRAMS: ProgramDef[] = [
  {
    code: "SCHOOL",
    name: "School Adoption Program",
    shortName: "School",
    description: "Adopted government high schools (with HYSEA): digital labs, remedial learning, career guidance for Class 6–10.",
    portalName: "School coordinator sheets (per school, per year)",
    portalIdExample: "SAP-36012-000417",
    stage: 1,
    color: "#c8552b",
    eligibility: {
      minAge: 10,
      maxAge: 18,
      educationLevels: ["class_5", "class_6", "class_7", "class_8", "class_9", "class_10"],
      requireGuardianPhone: true,
      requireGuardianConsentUnder18: true,
      notes: "Student of an adopted school, Class 6–10. Guardian consent needed under 18.",
    },
  },
  {
    code: "SKILLS",
    name: "Skill Centres (Youth Employment & Vocational)",
    shortName: "Skills",
    description: "Free 2–4 month placement-linked courses: CRM, retail, data entry, Tally, electrician, beauty & wellness.",
    portalName: "nirmaanskills.org/application",
    portalIdExample: "NSK/HYD/24/01877",
    stage: 2,
    color: "#178a6a",
    eligibility: {
      minAge: 18,
      maxAge: 35,
      minEducation: "class_10",
      requirePhone: true,
      excludeIfActiveIn: ["SKILLS", "WIT"],
      notes: "Age 18–35, at least Class 10 passed, own mobile number, not already in a running course.",
    },
  },
  {
    code: "WIT",
    name: "Women in Tech (Learning Platform)",
    shortName: "Women in Tech",
    description: "Certification-cum-placement for women graduates: Web Development, ITeS, Soft Skills (with Infosys, HSBC).",
    portalName: "shiksha.nirmaan.org / code.nirmaan.org",
    portalIdExample: "SHK-24-004512",
    stage: 2,
    color: "#c4880f",
    eligibility: {
      genders: ["F"],
      minAge: 18,
      maxAge: 27,
      minEducation: "graduate",
      degrees: ["B.Sc", "B.Tech", "BCA", "B.Com", "M.Sc", "M.Tech", "MCA"],
      passoutWithinYears: 3,
      requirePhone: true,
      excludeIfActiveIn: ["SKILLS", "WIT"],
      notes: "Women graduates (B.Sc/B.Tech/BCA/B.Com/M.Sc/M.Tech/MCA), passed out in the last 3 years, age 18–27.",
    },
  },
  {
    code: "HIRING",
    name: "Impact Hiring (Project UDAAN)",
    shortName: "Impact Hiring",
    description: "Entry-level placements with partner employers, with 3/6/12-month retention follow-up.",
    portalName: "impacthiring.nirmaan.org",
    portalIdExample: "IHJS-0031842",
    stage: 3,
    color: "#2a6fd0",
    eligibility: {
      minAge: 18,
      maxAge: 35,
      requirePhone: true,
      qualifyingPath: { completedPrograms: ["SKILLS", "WIT"], orMinEducation: "graduate" },
      excludeIfActiveIn: ["HIRING"],
      notes: "Age 18–35 and either completed a Nirmaan course or a graduate. Job seekers already in an active placement are excluded.",
    },
  },
  {
    code: "HELPLINE",
    name: "Vidya Helpline",
    shortName: "Helpline",
    description: "Free career-guidance phone line for government-school students and parents.",
    portalName: "Vidya Helpline call log",
    portalIdExample: "VHL-2611-08812",
    stage: 0,
    color: "#9b45b0",
    eligibility: { notes: "Open to everyone." },
  },
];

export const PROGRAM_BY_CODE = Object.fromEntries(PROGRAMS.map((p) => [p.code, p])) as Record<ProgramCode, ProgramDef>;

export const PROGRAM_CODES = PROGRAMS.map((p) => p.code);

export function programName(code: string | null | undefined) {
  if (!code) return "";
  return PROGRAM_BY_CODE[code as ProgramCode]?.shortName ?? code;
}

export const ENROLLMENT_STATUS_LABEL: Record<string, string> = {
  applied: "Applied",
  active: "Active",
  studying: "Studying",
  completed: "Completed",
  dropped: "Dropped out",
  placed: "Placed",
  left_job: "Left job",
};

export const EDUCATION_LEVELS = [
  "class_5",
  "class_6",
  "class_7",
  "class_8",
  "class_9",
  "class_10",
  "class_12",
  "diploma",
  "graduate",
  "postgraduate",
] as const;

export const EDUCATION_LABEL: Record<string, string> = {
  class_5: "Class 5",
  class_6: "Class 6",
  class_7: "Class 7",
  class_8: "Class 8",
  class_9: "Class 9",
  class_10: "Class 10",
  class_12: "Class 12 / Intermediate",
  diploma: "Diploma / ITI",
  graduate: "Graduate",
  postgraduate: "Postgraduate",
};

export function educationRank(level: string | null | undefined): number {
  if (!level) return -1;
  return EDUCATION_LEVELS.indexOf(level as (typeof EDUCATION_LEVELS)[number]);
}
