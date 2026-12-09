/**
 * The beneficiary's own view. A person proves who they are with their N1 ID (or any old portal ID) plus date of birth,
 * then sees only their own journey, programs and next steps. No phone numbers, guardian details or staff notes.
 */
import { sql } from "drizzle-orm";
import { rows, getDb } from "@/db/client";
import { getPerson } from "./person";
import { parseN1Id } from "./n1id";
import { programName, ENROLLMENT_STATUS_LABEL, type ProgramCode } from "./programs";
import { announce } from "./live";

export interface SelfView {
  n1Id: string;
  firstName: string;
  fullName: string;
  programs: { program: string; programName: string; status: string; statusLabel: string; course: string | null; where: string | null; started: string | null; ended: string | null }[];
  journey: { date: string; title: string }[];
  eligibleFor: { program: string; programName: string }[];
  consentReferral: boolean;
}

async function resolve(idRaw: string): Promise<string | null> {
  const raw = idRaw.trim();
  if (!raw) return null;
  const n1 = parseN1Id(raw);
  if (n1) return n1;
  if (!/^[A-Za-z0-9\-_/]{5,40}$/.test(raw)) return null;
  const r = await rows<{ n1_id: string }>(sql`SELECT n1_id FROM source_records WHERE upper(portal_record_id) = ${raw.toUpperCase()} LIMIT 1`);
  return r[0]?.n1_id ?? null;
}

/** Returns the person's own view, or null. Wrong ID and wrong date of birth look identical on purpose. */
export async function selfView(id: string, dob: string): Promise<SelfView | null> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
  const n1 = await resolve(id);
  if (!n1) return null;
  const b = await getPerson(n1);
  if (!b || b.person.dob !== dob) return null;
  const p = b.person;
  const have = new Set(b.enrollments.map((e) => e.program));
  return {
    n1Id: p.n1Id,
    firstName: p.fullName.split(" ").find((w) => w.length > 1 && !w.endsWith(".")) ?? p.fullName,
    fullName: p.fullName,
    programs: b.enrollments.map((e) => ({
      program: e.program,
      programName: programName(e.program),
      status: e.status,
      statusLabel: ENROLLMENT_STATUS_LABEL[e.status] ?? e.status,
      course: e.course ?? (e.details.class ? `Class ${e.details.class}` : null),
      where: e.site_name ?? (e.details.school as string | undefined) ?? (e.details.employer as string | undefined) ?? null,
      started: e.started_on,
      ended: e.ended_on,
    })),
    journey: b.events.slice(-8).map((e) => ({ date: e.occurred_on, title: e.title })),
    eligibleFor: (Object.entries(b.eligibility) as [ProgramCode, { verdict: string }][]).filter(([c, r]) => r.verdict === "eligible" && !have.has(c)).map(([c]) => ({ program: c, programName: programName(c) })),
    consentReferral: p.consentReferral,
  };
}

export async function setReferralConsent(id: string, dob: string, value: boolean): Promise<boolean> {
  const v = await selfView(id, dob);
  if (!v) return false;
  const db = await getDb();
  await db.execute(sql`UPDATE persons SET consent_referral = ${value}, updated_at = now() WHERE n1_id = ${v.n1Id}`);
  await announce("beneficiary", "person.update", { title: `${v.fullName} ${value ? "agreed to" : "stopped"} receiving offers for other programs`, detail: "Changed from the self-service page", n1Id: v.n1Id });
  return true;
}
