/**
 * Adapters: one per legacy portal. Each knows its portal's columns, ID format, status words and quirks, and turns
 * a raw row into a CanonicalRecord. A "generic" adapter handles any other sheet through a column mapping the user
 * confirms in the upload screen (the bulk-upload template uses it too).
 */
import { normDegree, normDistrict, normEducation, normEmail, normGender, normPhone, parseDob, cleanDisplayName, ageOn } from "../normalize";
import type { ProgramCode } from "../programs";
import type { CanonicalRecord, RawRow } from "./types";

export interface Adapter {
  id: string;
  label: string;
  portal: ProgramCode;
  description: string;
  /** headers that identify this portal's export */
  signature: string[];
  toCanonical(row: RawRow, mapping?: Record<string, string>): CanonicalRecord;
}

const s = (v: unknown): string => (v === null || v === undefined ? "" : String(v).trim());
const num = (v: unknown): number | null => {
  const t = s(v).replace(/[^\d.]/g, "");
  return t ? Number(t) : null;
};
const iso = (v: unknown): string | null => {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const t = s(v);
  return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : t ? parseDob(t).dob : null;
};

function isTestRow(name: string, phone: string | null) {
  return /\btest\b|dummy|sample/i.test(name) || phone === null && /^9{10}$/.test(name);
}

function base(portal: ProgramCode, id: string, raw: RawRow): CanonicalRecord {
  return {
    portal,
    portalRecordId: id,
    identity: { fullName: "", gender: null, dob: null, dobQuality: null, phone: null, guardianName: null, guardianPhone: null, email: null, district: null, sscHallTicket: null },
    person: { educationLevel: null, educationStatus: null, degree: null, passoutYear: null, institution: null, city: null, pincode: null, disability: null },
    enrollment: null,
    events: [],
    asOf: null,
    warnings: [],
    reject: null,
    raw,
  };
}

function finish(r: CanonicalRecord): CanonicalRecord {
  if (!r.portalRecordId) r.reject = "No portal ID";
  else if (!r.identity.fullName) r.reject = "No name";
  else if (isTestRow(r.identity.fullName, r.identity.phone)) r.reject = "Test / dummy record";
  else if (!r.identity.dob && !r.identity.phone && !r.identity.guardianPhone && !r.identity.email)
    r.reject = "No date of birth and no contact number: cannot be identified";
  if (r.identity.dobQuality === "ambiguous") r.warnings.push("Day and month could be either way round");
  if (r.identity.dobQuality === "placeholder") r.warnings.push("Date of birth looks like a placeholder (01/01)");
  if (!r.identity.phone && !r.identity.guardianPhone) r.warnings.push("No valid mobile number");
  return r;
}

/* ------------------------------------------------------------------ School Adoption master sheet */

const school: Adapter = {
  id: "school_adoption_v1",
  label: "School Adoption — coordinator sheet",
  portal: "SCHOOL",
  description: "Excel master sheet kept by school coordinators. One row per student, parent's phone, dd/mm/yyyy dates.",
  signature: ["Student ID", "Student Name", "Parent Mobile", "School UDISE"],
  toCanonical(row) {
    const id = s(row["Student ID"]);
    const r = base("SCHOOL", id, row);
    const dob = parseDob(row["Date of Birth"]);
    r.identity = {
      ...r.identity,
      fullName: cleanDisplayName(s(row["Student Name"])),
      gender: normGender(({ g: "F", b: "M", girl: "F", boy: "M" } as Record<string, string>)[s(row.Gender).toLowerCase()] ?? row.Gender),
      dob: dob.dob,
      dobQuality: dob.quality,
      guardianName: cleanDisplayName(s(row["Father / Guardian Name"])) || null,
      guardianPhone: normPhone(row["Parent Mobile"]),
      district: normDistrict(row.District),
      sscHallTicket: s(row["SSC Hall Ticket"]) || null,
    };
    const cls = Number(s(row["Current / Last Class"]).replace(/\D/g, "")) || null;
    const statusWord = s(row.Status).toLowerCase();
    const status = statusWord.startsWith("pass") ? "completed" : statusWord.includes("disc") || statusWord.includes("tc") ? "dropped" : "active";
    const admission = num(row["Admission Year"]);
    const sscYear = num(row["SSC Year"]);
    r.person = {
      ...r.person,
      educationLevel: status === "completed" ? "class_10" : cls ? `class_${cls}` : null,
      educationStatus: status === "completed" ? "completed" : status === "dropped" ? "dropped" : "studying",
      passoutYear: sscYear,
      institution: s(row["School Name"]) || null,
      city: s(row.Village) || null,
      consentGuardian: true,
    };
    const udise = s(row["School UDISE"]);
    const start = admission ? `${admission}-06-12` : null;
    const end = status === "completed" && sscYear ? `${sscYear}-04-30` : status === "dropped" && admission ? `${Math.max(admission, (admission ?? 0) + Math.max(0, (cls ?? 6) - 6))}-11-30` : null;
    r.enrollment = {
      program: "SCHOOL",
      ref: id,
      status,
      course: cls ? `Class ${cls}` : null,
      batchId: null,
      siteId: udise || null,
      startedOn: start,
      endedOn: end,
      details: {
        class: cls,
        attendancePct: num(row["Attendance %"]),
        baselineScore: num(row["Baseline Score"]),
        endlineScore: num(row["Endline Score"]),
        digitalLabSessions: num(row["Digital Lab Sessions"]),
        sscHallTicket: s(row["SSC Hall Ticket"]) || null,
        school: s(row["School Name"]),
      },
    };
    if (start) r.events.push({ program: "SCHOOL", type: "school_joined", date: start, title: `Joined ${s(row["School Name"])} (adopted school)` });
    if (status === "completed" && sscYear) r.events.push({ program: "SCHOOL", type: "ssc_passed", date: `${sscYear}-05-15`, title: "Passed Class 10 (SSC)" });
    if (status === "dropped" && end) r.events.push({ program: "SCHOOL", type: "school_dropped", date: end, title: `Left school in Class ${cls ?? "?"}` });
    r.asOf = end ?? `${new Date().getUTCFullYear()}-06-01`;
    return finish(r);
  },
};

/* ------------------------------------------------------------------ Learning Platform / Women in Tech */

const shiksha: Adapter = {
  id: "shiksha_v1",
  label: "Learning Platform / Women in Tech (shiksha.nirmaan.org)",
  portal: "WIT",
  description: "Registration export with guardian, income and education fields; ISO dates.",
  signature: ["registration_id", "first_name", "guardian_mobile", "batch_code"],
  toCanonical(row) {
    const id = s(row.registration_id);
    const r = base("WIT", id, row);
    const dob = parseDob(row.date_of_birth);
    r.identity = {
      ...r.identity,
      fullName: cleanDisplayName(`${s(row.first_name)} ${s(row.last_name)}`),
      gender: normGender(row.gender),
      dob: dob.dob,
      dobQuality: dob.quality,
      phone: normPhone(row.mobile),
      guardianName: cleanDisplayName(`${s(row.guardian_first_name)} ${s(row.guardian_last_name)}`) || null,
      guardianPhone: normPhone(row.guardian_mobile),
      email: normEmail(row.email),
      district: normDistrict(row.district),
    };
    const q = s(row.qualification);
    r.person = {
      ...r.person,
      educationLevel: normEducation(q) ?? "graduate",
      educationStatus: s(row.qualification_status).toLowerCase().startsWith("final") ? "studying" : "completed",
      degree: normDegree(q.split(/[\s(-]/)[0]),
      passoutYear: num(row.passout_year),
      institution: s(row.college) || null,
      city: s(row.city) || null,
      pincode: s(row.pincode) || null,
    };
    const st = s(row.status).toLowerCase();
    const status = st === "placed" ? "placed" : st === "completed" ? "completed" : st === "dropped" ? "dropped" : st === "enrolled" ? "applied" : "active";
    const start = iso(row.enrolled_on);
    r.enrollment = {
      program: "WIT",
      ref: id,
      status,
      course: s(row.course) || null,
      batchId: s(row.batch_code) || null,
      siteId: s(row.batch_code) ? `WIT-${s(row.batch_code).split("-")[1]}` : null,
      startedOn: start,
      endedOn: null,
      details: {
        certificate: s(row.certificate_no) || null,
        placedCompany: s(row.placed_company) || null,
        annualIncome: s(row.annual_income) || null,
        familyMembers: num(row.family_members),
        languages: s(row.languages_known) || null,
      },
    };
    if (start) r.events.push({ program: "WIT", type: "enrolled", date: start, title: `Joined Women in Tech: ${s(row.course)}` });
    if (s(row.certificate_no)) r.events.push({ program: "WIT", type: "certified", date: start ?? "2020-01-01", title: `Certified in ${s(row.course)}`, details: { certificate: s(row.certificate_no) } });
    if (status === "placed") r.events.push({ program: "WIT", type: "placed", date: start ?? "2020-01-01", title: `Placed at ${s(row.placed_company)}` });
    if (status === "dropped") r.events.push({ program: "WIT", type: "dropped", date: start ?? "2020-01-01", title: `Dropped out of ${s(row.course)}` });
    r.asOf = start;
    return finish(r);
  },
};

/* ------------------------------------------------------------------ Skill centres MIS */

const skills: Adapter = {
  id: "nsk_mis_v1",
  label: "Skill centres MIS (nirmaanskills.org)",
  portal: "SKILLS",
  description: "One row per course enrolment. dd-mm-yyyy dates, Alternate No is usually a parent's phone.",
  signature: ["Candidate ID", "Enrollment No", "Candidate Name", "Batch"],
  toCanonical(row) {
    const id = s(row["Candidate ID"]);
    const r = base("SKILLS", id, row);
    const dob = parseDob(row.DOB, row["Batch Start"] ? new Date(s(row["Batch Start"]) + "T00:00:00Z") : undefined);
    const qual = s(row.Qualification);
    r.identity = {
      ...r.identity,
      fullName: cleanDisplayName(s(row["Candidate Name"])),
      gender: normGender(s(row.Sex) === "T" ? "O" : row.Sex),
      dob: dob.dob,
      dobQuality: dob.quality,
      phone: normPhone(row["Mobile No"]),
      guardianName: cleanDisplayName(s(row["Father Name"])) || null,
      guardianPhone: normPhone(row["Alternate No"]),
      district: normDistrict(row.District),
    };
    const deg = normDegree(qual);
    r.person = {
      ...r.person,
      educationLevel: normEducation(qual),
      educationStatus: "completed",
      degree: normEducation(qual) === "graduate" ? deg : null,
      city: s(row["Centre City"]) || null,
      disability: s(row.PwD).toLowerCase() === "yes",
    };
    const st = s(row.Status).toLowerCase();
    const status = st === "completed" ? "completed" : st === "dropped" ? "dropped" : st === "registered" ? "applied" : "active";
    const start = iso(row["Batch Start"]);
    const end = iso(row["Batch End"]);
    const batch = s(row.Batch);
    r.enrollment = {
      program: "SKILLS",
      ref: s(row["Enrollment No"]) || id,
      status,
      course: s(row.Course) || null,
      batchId: batch || null,
      siteId: batch ? `CEN-${batch.split("-")[1]}` : null,
      startedOn: start,
      endedOn: status === "completed" || status === "dropped" ? end : null,
      details: {
        attendancePct: num(row["Attendance %"]),
        assessment: s(row["Assessment Result"]) || null,
        certified: s(row.Certified) === "Y",
        dropoutReason: s(row["Dropout Reason"]) || null,
        centre: s(row.Centre),
      },
    };
    if (start) r.events.push({ program: "SKILLS", type: status === "applied" ? "applied" : "enrolled", date: start, title: `${status === "applied" ? "Registered for" : "Started"} ${s(row.Course)} at ${s(row.Centre)}` });
    if (status === "completed" && end)
      r.events.push({ program: "SKILLS", type: s(row.Certified) === "Y" ? "certified" : "completed", date: end, title: s(row.Certified) === "Y" ? `Certified: ${s(row.Course)}` : `Completed ${s(row.Course)} (not certified)` });
    if (status === "dropped" && start && end) {
      const mid = new Date((new Date(start).getTime() + new Date(end).getTime()) / 2).toISOString().slice(0, 10);
      r.events.push({ program: "SKILLS", type: "dropped", date: mid, title: `Dropped out of ${s(row.Course)}${s(row["Dropout Reason"]) ? ` (${s(row["Dropout Reason"])})` : ""}` });
    }
    r.asOf = start;
    return finish(r);
  },
};

/* ------------------------------------------------------------------ Impact Hiring CRM */

const hiring: Adapter = {
  id: "impact_hiring_v1",
  label: "Impact Hiring CRM (impacthiring.nirmaan.org)",
  portal: "HIRING",
  description: "JSON API export. Name as per SSC certificate (surname first, capitals), +91 phones, placement and retention.",
  signature: ["jobseekerId", "fullNameAsPerSSC"],
  toCanonical(row) {
    const id = s(row.jobseekerId);
    const r = base("HIRING", id, row);
    const dob = parseDob(row.dob);
    r.identity = {
      ...r.identity,
      fullName: cleanDisplayName(s(row.fullNameAsPerSSC)),
      gender: normGender(row.gender),
      dob: dob.dob,
      dobQuality: dob.quality,
      phone: normPhone(row.mobile),
      email: normEmail(row.email),
      district: normDistrict(row.district),
      sscHallTicket: s(row.sscHallTicketNo) || null,
    };
    const q = s(row.qualification);
    const level = normEducation(q);
    r.person = { ...r.person, educationLevel: level, educationStatus: "completed", degree: level === "graduate" ? normDegree(q) : null, passoutYear: Number(row.yearOfPassing) || null, institution: s(row.institution) || null };
    const pl = (row.placement ?? {}) as Record<string, unknown>;
    const ret = (pl.retention ?? {}) as Record<string, unknown>;
    const left = [ret.day90, ret.day180, ret.day365].includes("Left");
    const status = s(pl.status) === "Joined" ? (left ? "left_job" : "placed") : "active";
    const reg = iso(row.registeredOn);
    const join = iso(pl.joiningDate);
    r.enrollment = {
      program: "HIRING",
      ref: id,
      status,
      course: s(pl.role) || null,
      batchId: null,
      siteId: s(pl.employerId) || null,
      startedOn: reg,
      endedOn: null,
      details: {
        source: s(row.sourceProgram) || null,
        employer: s(pl.employer) || null,
        role: s(pl.role) || null,
        monthlySalary: num(pl.monthlySalary),
        joiningDate: join,
        offerStatus: s(pl.status) || null,
        retention90: s(ret.day90) || null,
        retention180: s(ret.day180) || null,
        retention365: s(ret.day365) || null,
      },
    };
    if (reg) r.events.push({ program: "HIRING", type: "jobseeker", date: reg, title: `Registered as a job seeker (${s(row.sourceProgram) || "direct"})` });
    if (join) {
      r.events.push({ program: "HIRING", type: "placed", date: join, title: `Joined ${s(pl.employer)} as ${s(pl.role)}`, details: { salary: num(pl.monthlySalary) } });
      const add = (d: number) => {
        const t = new Date(join + "T00:00:00Z");
        t.setUTCDate(t.getUTCDate() + d);
        return t.toISOString().slice(0, 10);
      };
      if (ret.day90) r.events.push({ program: "HIRING", type: ret.day90 === "Left" ? "left_job" : "retention_check", date: add(90), title: ret.day90 === "Left" ? "Left the job before 3 months" : "Still in the job at 3 months" });
      if (ret.day180 && ret.day90 !== "Left") r.events.push({ program: "HIRING", type: ret.day180 === "Left" ? "left_job" : "retention_check", date: add(180), title: ret.day180 === "Left" ? "Left the job before 6 months" : "Still in the job at 6 months" });
      if (ret.day365 && ret.day180 === "Active") r.events.push({ program: "HIRING", type: ret.day365 === "Left" ? "left_job" : "retention_check", date: add(365), title: ret.day365 === "Left" ? "Left the job before 12 months" : "Still in the job at 12 months" });
    } else if (s(pl.status) === "Offer Declined" && reg) r.events.push({ program: "HIRING", type: "offer_declined", date: reg, title: "Declined a job offer" });
    r.asOf = join ?? reg;
    return finish(r);
  },
};

/* ------------------------------------------------------------------ Vidya Helpline */

const helpline: Adapter = {
  id: "vidya_helpline_v1",
  label: "Vidya Helpline call log",
  portal: "HELPLINE",
  description: "One row per call. Caller is often a parent. The phone column was renamed from caller_mobile to contact_no on 2026-04-02.",
  signature: ["call_id", "caller_type", "query_category"],
  toCanonical(row) {
    const id = s(row.call_id);
    const r = base("HELPLINE", id, row);
    const phone = normPhone(row.contact_no ?? row.caller_mobile);
    const parent = s(row.caller_type).toLowerCase() === "parent";
    r.identity = {
      ...r.identity,
      fullName: cleanDisplayName(s(row.student_name)),
      phone: parent ? null : phone,
      guardianPhone: parent ? phone : null,
      district: normDistrict(row.district),
    };
    const cls = s(row.student_class);
    r.person = { ...r.person, educationLevel: normEducation(cls), educationStatus: "studying", institution: s(row.school) || null };
    const date = iso(row.call_date) ?? new Date().toISOString().slice(0, 10);
    r.events.push({ program: "HELPLINE", type: "helpline_call", date, title: `Called Vidya Helpline: ${s(row.query_category)}`, details: { category: s(row.query_category), counsellor: s(row.counsellor), callerType: s(row.caller_type), followUp: s(row.follow_up_required) === "Yes" } });
    r.asOf = date;
    finish(r);
    if (r.reject === "No name") r.reject = "Caller did not give the student's name";
    return r;
  },
};

/* ------------------------------------------------------------------ Generic (any sheet + confirmed mapping; also the bulk-upload template) */

export const generic: Adapter = {
  id: "generic",
  label: "Other sheet / Nirmaan One bulk-upload template",
  portal: "SKILLS",
  description: "Any Excel or CSV. You confirm which column is which.",
  signature: [],
  toCanonical(row, mapping = {}) {
    const get = (k: string) => (mapping[k] ? row[mapping[k]] : undefined);
    const program = (s(get("program")).toUpperCase() || "SKILLS") as ProgramCode;
    const fullName = s(get("fullName")) || `${s(get("firstName"))} ${s(get("lastName"))}`.trim();
    const pid = s(get("portalRecordId"));
    const r = base(program, pid, row);
    const dob = parseDob(get("dob"));
    r.identity = {
      ...r.identity,
      fullName: cleanDisplayName(fullName),
      gender: normGender(get("gender")),
      dob: dob.dob,
      dobQuality: dob.quality,
      phone: normPhone(get("phone")),
      guardianName: cleanDisplayName(s(get("guardianName"))) || null,
      guardianPhone: normPhone(get("guardianPhone")),
      email: normEmail(get("email")),
      district: normDistrict(get("district")),
      sscHallTicket: s(get("sscHallTicket")) || null,
    };
    const ed = s(get("education"));
    const level = normEducation(ed);
    r.person = {
      ...r.person,
      educationLevel: level,
      educationStatus: level?.startsWith("class_") && level !== "class_10" ? "studying" : "completed",
      degree: s(get("degree")) ? normDegree(get("degree")) : level === "graduate" ? normDegree(ed) : null,
      passoutYear: num(get("passoutYear")),
      institution: s(get("institution")) || null,
      city: s(get("city")) || null,
      pincode: s(get("pincode")) || null,
      disability: ["yes", "y", "true", "1"].includes(s(get("disability")).toLowerCase()) || null,
    };
    if (mapping.phone && s(get("phone")) && !r.identity.phone) r.warnings.push(`"${s(get("phone"))}" is not a valid mobile number`);
    const batch = s(get("batchId"));
    const st = s(get("status")).toLowerCase();
    // status words the person confirmed on the preview (or the model drafted) win over the built-in guess
    const custom = mapping["__status:" + st];
    const status = custom ?? (st.startsWith("comp") ? "completed" : st.startsWith("drop") ? "dropped" : st.startsWith("act") || st.startsWith("ongo") ? "active" : "applied");
    if (program !== "HELPLINE") {
      r.enrollment = {
        program,
        ref: "", // filled in by ingest: portal id or a generated upload reference
        status,
        course: s(get("course")) || null,
        batchId: batch || null,
        siteId: batch && batch.startsWith("NSK-") ? `CEN-${batch.split("-")[1]}` : batch.startsWith("WIT-") ? `WIT-${batch.split("-")[1]}` : null,
        startedOn: null,
        endedOn: null,
        details: { uploadedVia: "bulk upload" },
      };
    }
    const age = ageOn(r.identity.dob);
    if (age !== null && (age < 5 || age > 80)) r.warnings.push(`Age ${age} looks wrong`);
    // new applicants have no old portal ID yet; ingest gives them an upload reference
    const out = finish({ ...r, portalRecordId: pid || "pending" });
    if (!pid) out.portalRecordId = "";
    return out;
  },
};

export const ADAPTERS: Adapter[] = [school, shiksha, skills, hiring, helpline];

export function detectAdapter(headers: string[]): { adapter: Adapter; confidence: number } | null {
  const H = new Set(headers.map((h) => h.trim()));
  let best: { adapter: Adapter; confidence: number } | null = null;
  for (const a of ADAPTERS) {
    const hit = a.signature.filter((c) => H.has(c)).length / a.signature.length;
    if (!best || hit > best.confidence) best = { adapter: a, confidence: hit };
  }
  return best && best.confidence >= 0.75 ? best : null;
}

export function adapterById(id: string): Adapter | undefined {
  return id === "generic" ? generic : ADAPTERS.find((a) => a.id === id);
}
