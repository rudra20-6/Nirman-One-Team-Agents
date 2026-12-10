/**
 * Public sign-up: a beneficiary registers on a program portal (School, Skills, Jobs). The record goes through the same
 * path as a migrated or uploaded one: matched against everyone known, given an existing N1 ID or a new one, checked
 * for eligibility, then announced live on the admin side.
 */
import { z } from "zod";
import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { generic } from "./import/adapters";
import { ingest, withLock } from "./import/ingest";
import { computeOutreach } from "./outreach";
import { announce } from "./live";
import { parseN1Id } from "./n1id";
import { programName, type ProgramCode } from "./programs";
import { getPrograms } from "./programs-db";
import { eligibilityFor, programRules, type PersonRow } from "./person";

export const SIGNUP_PROGRAMS = ["SCHOOL", "SKILLS", "HIRING"] as const;

export const SignupBody = z.object({
  program: z.enum(SIGNUP_PROGRAMS),
  fullName: z.string().trim().min(2, "Enter your full name").max(120),
  gender: z.enum(["F", "M", "O"]),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter your date of birth"),
  phone: z.string().trim().max(20).optional().default(""),
  email: z.string().trim().max(120).optional().default(""),
  guardianName: z.string().trim().max(120).optional().default(""),
  guardianPhone: z.string().trim().max(20).optional().default(""),
  district: z.string().trim().max(60).optional().default(""),
  education: z.string().trim().max(40).optional().default(""),
  degree: z.string().trim().max(40).optional().default(""),
  passoutYear: z.string().trim().max(4).optional().default(""),
  institution: z.string().trim().max(120).optional().default(""),
  course: z.string().trim().max(80).optional().default(""),
  batchId: z.string().trim().max(60).optional().default(""),
  n1Id: z.string().trim().max(20).optional().default(""),
  consent: z.literal(true, { error: "Please agree to continue" }),
  consentReferral: z.boolean().optional().default(true),
});
export type SignupInput = z.infer<typeof SignupBody>;

const MAPPING: Record<string, string> = Object.fromEntries(
  ["fullName", "gender", "dob", "phone", "email", "guardianName", "guardianPhone", "district", "education", "degree", "passoutYear", "institution", "course", "batchId"].map((k) => [k, k]),
);

export interface SignupResult {
  ok: boolean;
  n1Id?: string;
  outcome?: string;
  existing?: boolean;
  program: string;
  message: string;
  failures?: string[];
  eligibleFor?: { program: string; verdict: string }[];
}

export async function registerBeneficiary(input: SignupInput): Promise<SignupResult> {
  const program = input.program as ProgramCode;
  const rec = generic.toCanonical({ ...input }, MAPPING);
  rec.portal = program;
  if (rec.enrollment) {
    rec.enrollment.program = program;
    rec.enrollment.status = "applied";
    rec.enrollment.details = { uploadedVia: "public sign-up portal" };
    rec.enrollment.startedOn = new Date().toISOString().slice(0, 10);
  }
  rec.asOf = new Date().toISOString().slice(0, 10);
  rec.person.consentGuardian = !!input.guardianPhone;
  const hint = input.n1Id ? parseN1Id(input.n1Id) : null;
  if (input.n1Id && !hint) return { ok: false, program, message: "That N1 ID has a typo in it (the last character is a checksum). Check the card, or leave it empty." };

  const s = await withLock(() =>
    ingest([rec], { portal: program, channel: "signup", actor: "public-portal", fileName: "signup", adapterId: "generic", mapping: MAPPING, dryRun: false, enforceEligibility: true, n1Hints: hint ? { 0: hint } : undefined }),
  );
  const row = s.rows[0];
  if (!row || row.outcome === "rejected") {
    return { ok: false, program, message: row?.reason ?? "We could not register this application", failures: row?.eligibilityFails };
  }
  const n1Id = row.n1Id!;
  const db = await getDb();
  if (!input.consentReferral) await db.execute(sql`UPDATE persons SET consent_referral = false WHERE n1_id = ${n1Id}`);

  const existing = row.outcome === "linked" || row.outcome === "unchanged" || row.outcome === "updated";
  const [person] = (await db.execute(sql`SELECT * FROM persons WHERE n1_id = ${n1Id}`)).rows as Record<string, unknown>[];
  const enr = (await db.execute(sql`SELECT program, status FROM enrollments WHERE n1_id = ${n1Id}`)).rows as { program: string; status: string }[];
  const rules = await programRules();
  const p = {
    ...person,
    n1Id,
    fullName: person.full_name,
    educationLevel: person.education_level,
    educationStatus: person.education_status,
    passoutYear: person.passout_year,
    guardianPhone: person.guardian_phone,
    consentGuardian: person.consent_guardian,
  } as unknown as PersonRow;
  const allPrograms = await getPrograms();
  const eligibleFor = allPrograms
    .filter((prog) => !enr.some((e) => e.program === prog.code))
    .map((prog) => ({ program: prog.code, verdict: eligibilityFor(p, enr, rules[prog.code] ?? prog.eligibility ?? {}).verdict }))
    .filter((x) => x.verdict === "eligible");

  await computeOutreach([n1Id]);
  await announce("public-portal", "signup.portal", {
    title: `${rec.identity.fullName} signed up for ${programName(program)}${existing ? " (already known)" : ""}`,
    detail: existing ? `Matched to existing ${n1Id}; now in ${[...new Set(enr.map((e) => programName(e.program)))].join(", ")}` : `New N1 ID ${n1Id} issued`,
    n1Id,
    program,
  });

  return {
    ok: true,
    n1Id,
    outcome: row.outcome,
    existing,
    program,
    eligibleFor,
    message:
      row.outcome === "review"
        ? "You are registered. A Nirmaan team member will check whether you have registered with us before."
        : existing
          ? "Welcome back. We found your earlier records, so you keep the same ID."
          : "You are registered.",
  };
}
