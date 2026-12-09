/**
 * Program eligibility. Each program has its own rules (stored as JSON on the program, editable by admins).
 * Every check returns pass / fail / unknown with a plain reason. "Unknown" (missing data) is never treated as
 * a fail: the person shows as "needs info", not "not eligible".
 */
import { educationRank, EDUCATION_LABEL, programName } from "./programs";
import { ageOn } from "./normalize";

export interface EligibilityRules {
  minAge?: number;
  maxAge?: number;
  genders?: ("F" | "M" | "O")[];
  /** allowed current education levels (e.g. school: Class 5–10) */
  educationLevels?: string[];
  /** minimum education attained */
  minEducation?: string;
  degrees?: string[];
  passoutWithinYears?: number;
  requirePhone?: boolean;
  requireGuardianPhone?: boolean;
  requireGuardianConsentUnder18?: boolean;
  /** person must not currently be active in these programs */
  excludeIfActiveIn?: string[];
  /** either completed one of these programs, or has this education */
  qualifyingPath?: { completedPrograms: string[]; orMinEducation?: string };
  districts?: string[];
  notes?: string;
}

export interface EligibilityProfile {
  gender: string | null;
  dob: string | null;
  educationLevel: string | null;
  educationStatus?: string | null;
  degree: string | null;
  passoutYear: number | null;
  phone: string | null;
  guardianPhone: string | null;
  consentGuardian: boolean;
  district: string | null;
  enrollments: { program: string; status: string }[];
}

export type CheckStatus = "pass" | "fail" | "unknown";
export interface Check {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
}
export interface EligibilityResult {
  verdict: "eligible" | "not_eligible" | "needs_info";
  checks: Check[];
}

const GENDER_LABEL: Record<string, string> = { F: "women", M: "men", O: "transgender / other" };

export function checkEligibility(p: EligibilityProfile, rules: EligibilityRules, today = new Date()): EligibilityResult {
  const checks: Check[] = [];
  const age = ageOn(p.dob, today);

  if (rules.minAge !== undefined || rules.maxAge !== undefined) {
    const range = `${rules.minAge ?? 0}–${rules.maxAge ?? "any"}`;
    if (age === null) checks.push({ id: "age", label: `Age ${range}`, status: "unknown", detail: "Date of birth not recorded" });
    else {
      const ok = (rules.minAge === undefined || age >= rules.minAge) && (rules.maxAge === undefined || age <= rules.maxAge);
      checks.push({ id: "age", label: `Age ${range}`, status: ok ? "pass" : "fail", detail: `Age ${age}` });
    }
  }

  if (rules.genders?.length) {
    const label = `Open to ${rules.genders.map((g) => GENDER_LABEL[g]).join(", ")}`;
    if (!p.gender) checks.push({ id: "gender", label, status: "unknown", detail: "Gender not recorded" });
    else checks.push({ id: "gender", label, status: rules.genders.includes(p.gender as "F") ? "pass" : "fail", detail: `Recorded as ${GENDER_LABEL[p.gender] ?? p.gender}` });
  }

  if (rules.educationLevels?.length) {
    const label = `Currently in ${rules.educationLevels.map((l) => EDUCATION_LABEL[l]).join(" / ").replace(/Class (\d+) \/ Class /g, "Class $1–")}`;
    if (!p.educationLevel) checks.push({ id: "education", label: "Current class", status: "unknown", detail: "Class not recorded" });
    else
      checks.push({
        id: "education",
        label,
        status: rules.educationLevels.includes(p.educationLevel) ? "pass" : "fail",
        detail: EDUCATION_LABEL[p.educationLevel] ?? p.educationLevel,
      });
  }

  if (rules.minEducation) {
    const label = `At least ${EDUCATION_LABEL[rules.minEducation]}`;
    if (!p.educationLevel) checks.push({ id: "min_education", label, status: "unknown", detail: "Education not recorded" });
    else {
      // someone *in* Class 10 hasn't passed it yet
      const attained = p.educationStatus === "studying" ? educationRank(p.educationLevel) - 1 : educationRank(p.educationLevel);
      checks.push({
        id: "min_education",
        label,
        status: attained >= educationRank(rules.minEducation) ? "pass" : "fail",
        detail: `${EDUCATION_LABEL[p.educationLevel] ?? p.educationLevel}${p.educationStatus ? ` (${p.educationStatus})` : ""}`,
      });
    }
  }

  if (rules.degrees?.length) {
    const label = `Degree: ${rules.degrees.join(", ")}`;
    if (!p.degree) checks.push({ id: "degree", label, status: "unknown", detail: "Degree not recorded" });
    else checks.push({ id: "degree", label, status: rules.degrees.includes(p.degree) ? "pass" : "fail", detail: p.degree });
  }

  if (rules.passoutWithinYears !== undefined) {
    const label = `Passed out in the last ${rules.passoutWithinYears} years`;
    if (!p.passoutYear) checks.push({ id: "passout", label, status: "unknown", detail: "Pass-out year not recorded" });
    else {
      const yr = today.getUTCFullYear();
      const ok = p.passoutYear >= yr - rules.passoutWithinYears && p.passoutYear <= yr + 1;
      checks.push({ id: "passout", label, status: ok ? "pass" : "fail", detail: `Pass-out ${p.passoutYear}` });
    }
  }

  if (rules.requirePhone)
    checks.push({ id: "phone", label: "Own mobile number", status: p.phone ? "pass" : "unknown", detail: p.phone ? "On file" : "No own number on file" });

  if (rules.requireGuardianPhone)
    checks.push({
      id: "guardian_phone",
      label: "Guardian phone",
      status: p.guardianPhone ? "pass" : "unknown",
      detail: p.guardianPhone ? "On file" : "No guardian number on file",
    });

  if (rules.requireGuardianConsentUnder18 && age !== null && age < 18)
    checks.push({
      id: "guardian_consent",
      label: "Guardian consent (under 18)",
      status: p.consentGuardian ? "pass" : "unknown",
      detail: p.consentGuardian ? "Recorded" : "Not yet recorded",
    });

  if (rules.excludeIfActiveIn?.length) {
    const active = p.enrollments.find((e) => rules.excludeIfActiveIn!.includes(e.program) && (e.status === "active" || e.status === "applied"));
    checks.push({
      id: "not_active",
      label: `Not already in a running ${rules.excludeIfActiveIn.map(programName).join(" / ")} course`,
      status: active ? "fail" : "pass",
      detail: active ? `Currently ${active.status} in ${programName(active.program)}` : "No running enrolment",
    });
  }

  if (rules.qualifyingPath) {
    const { completedPrograms, orMinEducation } = rules.qualifyingPath;
    const done = p.enrollments.find((e) => completedPrograms.includes(e.program) && (e.status === "completed" || e.status === "placed"));
    const edOk = orMinEducation && p.educationLevel ? educationRank(p.educationLevel) >= educationRank(orMinEducation) && p.educationStatus !== "studying" : false;
    const label = `Completed ${completedPrograms.map(programName).join(" or ")}${orMinEducation ? ` — or ${EDUCATION_LABEL[orMinEducation]}` : ""}`;
    checks.push({
      id: "pathway",
      label,
      status: done || edOk ? "pass" : !p.educationLevel && orMinEducation ? "unknown" : "fail",
      detail: done ? `Completed ${programName(done.program)}` : edOk ? EDUCATION_LABEL[p.educationLevel!] : "No completed course or qualifying education",
    });
  }

  if (rules.districts?.length) {
    if (!p.district) checks.push({ id: "district", label: "Serves this district", status: "unknown", detail: "District not recorded" });
    else checks.push({ id: "district", label: "Serves this district", status: rules.districts.includes(p.district) ? "pass" : "fail", detail: p.district });
  }

  const verdict = checks.some((c) => c.status === "fail") ? "not_eligible" : checks.some((c) => c.status === "unknown") ? "needs_info" : "eligible";
  return { verdict, checks };
}
