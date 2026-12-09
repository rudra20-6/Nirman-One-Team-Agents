import type { IdentityFields } from "../matching";
import type { ProgramCode } from "../programs";

/** One portal row, translated into Nirmaan One's shape. Every adapter produces this. */
export interface CanonicalRecord {
  portal: ProgramCode;
  portalRecordId: string;
  identity: IdentityFields;
  person: {
    educationLevel: string | null;
    educationStatus: string | null;
    degree: string | null;
    passoutYear: number | null;
    institution: string | null;
    city: string | null;
    pincode: string | null;
    disability: boolean | null;
    consentGuardian?: boolean;
  };
  enrollment: {
    program: ProgramCode;
    ref: string;
    status: string;
    course: string | null;
    batchId: string | null;
    siteId: string | null;
    startedOn: string | null;
    endedOn: string | null;
    details: Record<string, unknown>;
  } | null;
  events: { program: ProgramCode; type: string; date: string; title: string; details?: Record<string, unknown> }[];
  /** the date this record describes, used to decide which contact details are newest */
  asOf: string | null;
  warnings: string[];
  reject: string | null;
  raw: Record<string, unknown>;
}

export type RawRow = Record<string, unknown>;

export interface FieldDef {
  key: string;
  label: string;
  synonyms: string[];
  required?: boolean;
}

/** Fields a generic bulk-upload sheet can map to. */
export const CANONICAL_FIELDS: FieldDef[] = [
  { key: "portalRecordId", label: "Old portal ID", synonyms: ["portal id", "student id", "candidate id", "registration id", "jobseeker id", "id", "reg no", "roll no", "portal id (old)"] },
  { key: "n1Id", label: "N1 ID (if known)", synonyms: ["n1 id", "nirmaan id", "n1"] },
  { key: "fullName", label: "Full name", synonyms: ["full name", "name", "student name", "candidate name", "beneficiary name", "applicant name"], required: true },
  { key: "firstName", label: "First name", synonyms: ["first name", "given name", "first_name"] },
  { key: "lastName", label: "Last name / surname", synonyms: ["last name", "surname", "last_name", "family name"] },
  { key: "gender", label: "Gender", synonyms: ["gender", "sex"] },
  { key: "dob", label: "Date of birth", synonyms: ["dob", "date of birth", "birth date", "date_of_birth", "d.o.b"] },
  { key: "phone", label: "Mobile (own)", synonyms: ["mobile", "phone", "mobile no", "mobile number", "contact", "contact no", "phone number", "whatsapp"] },
  { key: "guardianName", label: "Guardian / father name", synonyms: ["guardian name", "father name", "father / guardian name", "parent name", "guardian"] },
  { key: "guardianPhone", label: "Guardian mobile", synonyms: ["guardian mobile", "parent mobile", "alternate no", "guardian phone", "parent phone", "father mobile"] },
  { key: "email", label: "Email", synonyms: ["email", "email id", "e-mail", "mail"] },
  { key: "district", label: "District", synonyms: ["district", "dist"] },
  { key: "city", label: "City / village", synonyms: ["city", "village", "town", "city/village", "location"] },
  { key: "pincode", label: "PIN code", synonyms: ["pincode", "pin", "pin code", "postal code"] },
  { key: "education", label: "Education / qualification", synonyms: ["education", "qualification", "highest qualification", "class", "current class"] },
  { key: "degree", label: "Degree", synonyms: ["degree"] },
  { key: "passoutYear", label: "Pass-out year", synonyms: ["passout year", "pass out year", "year of passing", "passout_year", "completion year"] },
  { key: "institution", label: "School / college", synonyms: ["college", "institution", "school", "school name", "college name"] },
  { key: "program", label: "Program", synonyms: ["program", "programme", "scheme"] },
  { key: "batchId", label: "Batch code", synonyms: ["batch", "batch code", "batch id", "batch_code"] },
  { key: "course", label: "Course", synonyms: ["course", "trade", "course name"] },
  { key: "status", label: "Status", synonyms: ["status", "enrolment status", "enrollment status"] },
  { key: "sscHallTicket", label: "SSC hall-ticket no.", synonyms: ["ssc hall ticket", "hall ticket", "ssc no", "ssc hall ticket no"] },
  { key: "disability", label: "Person with disability", synonyms: ["pwd", "disability", "divyang"] },
];
