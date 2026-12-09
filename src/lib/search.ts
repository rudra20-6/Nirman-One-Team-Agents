/**
 * Search by anything a manager might have in hand: the N1 ID, any old portal ID (SAP-…, SHK-…, NSK-…, IH-…),
 * a portal enrolment number, a batch code, a phone (own or guardian's), an email, or a name with typos.
 * Old IDs keep working forever because every source record keeps its portal ID in the crosswalk.
 */
import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { parseN1Id, looksLikeN1Id } from "./n1id";
import { normPhone } from "./normalize";

export interface PersonHit {
  type: "person";
  n1Id: string;
  name: string;
  gender: string | null;
  dob: string | null;
  district: string | null;
  programs: string[];
  matchedOn: string;
  score: number;
}
export interface BatchHit {
  type: "batch";
  id: string;
  program: string;
  course: string;
  site: string;
  startDate: string;
}
export type Hit = PersonHit | BatchHit;

const PERSON_COLS = sql`p.n1_id, p.full_name, p.gender, p.dob, p.district,
  COALESCE((SELECT array_agg(DISTINCT e.program) FROM enrollments e WHERE e.n1_id = p.n1_id), '{}') AS programs`;

type Row = { n1_id: string; full_name: string; gender: string | null; dob: string | null; district: string | null; programs: string[]; matched?: string; sim?: number };

const toHit = (r: Row, matchedOn: string, score: number): PersonHit => ({
  type: "person",
  n1Id: r.n1_id,
  name: r.full_name,
  gender: r.gender,
  dob: r.dob,
  district: r.district,
  programs: r.programs ?? [],
  matchedOn: r.matched ?? matchedOn,
  score,
});

export async function search(qRaw: string, limit = 12): Promise<Hit[]> {
  const q = qRaw.trim();
  if (q.length < 2) return [];
  const hits = new Map<string, Hit>();
  const add = (h: Hit) => {
    const k = h.type === "person" ? h.n1Id : `b:${h.id}`;
    const cur = hits.get(k);
    if (!cur || (cur.type === "person" && h.type === "person" && h.score > cur.score)) hits.set(k, h);
  };

  // 1. N1 ID (typo-tolerant: O/0, I/L/1, missing dashes; the check character catches mistypes)
  const n1 = parseN1Id(q);
  if (n1) {
    const r = await rows<Row & { merged_into: string | null }>(sql`
      SELECT ${PERSON_COLS}, p.merged_into FROM persons p WHERE p.n1_id = ${n1} OR p.n1_id = (SELECT merged_into FROM persons WHERE n1_id = ${n1})`);
    for (const x of r) add(toHit(x, x.n1_id === n1 ? "N1 ID" : `N1 ID (merged from ${n1})`, 100));
  } else if (looksLikeN1Id(q)) {
    // looks like an N1 ID but the check character fails: probably a typo, so say nothing rather than guess
  }

  // 2. Old portal IDs and portal enrolment numbers (exact, then prefix)
  if (/[0-9]/.test(q) && /^[A-Za-z0-9\-_/]+$/.test(q) && q.length >= 4) {
    const up = q.toUpperCase();
    const r = await rows<Row>(sql`
      SELECT ${PERSON_COLS}, 'old ' || s.portal || ' ID ' || s.portal_record_id AS matched
      FROM source_records s JOIN persons p ON p.n1_id = s.n1_id
      WHERE upper(s.portal_record_id) = ${up}
      UNION ALL
      SELECT ${PERSON_COLS}, e.program || ' enrolment no. ' || e.ref AS matched
      FROM enrollments e JOIN persons p ON p.n1_id = e.n1_id
      WHERE upper(e.ref) = ${up}
      LIMIT 10`);
    for (const x of r) add(toHit(x, "Portal ID", 95));
    if (r.length === 0 && q.length >= 5) {
      const pr = await rows<Row>(sql`
        SELECT ${PERSON_COLS}, 'old ' || s.portal || ' ID ' || s.portal_record_id AS matched
        FROM source_records s JOIN persons p ON p.n1_id = s.n1_id
        WHERE upper(s.portal_record_id) LIKE ${up + "%"} LIMIT 8`);
      for (const x of pr) add(toHit(x, "Portal ID starts with", 70));
    }
    const b = await rows<{ id: string; program: string; course: string; site: string; start_date: string }>(sql`
      SELECT b.id, b.program, b.course, s.name AS site, b.start_date FROM batches b JOIN sites s ON s.id = b.site_id
      WHERE upper(b.id) LIKE ${up + "%"} ORDER BY b.start_date DESC LIMIT 5`);
    for (const x of b) add({ type: "batch", id: x.id, program: x.program, course: x.course, site: x.site, startDate: x.start_date });
  }

  // 3. Phone: own or guardian's, full or last digits
  const digits = q.replace(/\D/g, "");
  if (digits.length >= 6 && digits.length >= q.replace(/\s/g, "").length - 3) {
    const full = normPhone(digits);
    const r = full
      ? await rows<Row>(sql`SELECT ${PERSON_COLS}, CASE WHEN p.phone = ${full} THEN 'own mobile' ELSE 'guardian''s mobile' END AS matched
          FROM persons p WHERE (p.phone = ${full} OR p.guardian_phone = ${full}) AND p.status = 'active' LIMIT 12`)
      : await rows<Row>(sql`SELECT ${PERSON_COLS}, 'phone ending ' || ${digits} AS matched
          FROM persons p WHERE (p.phone LIKE ${"%" + digits} OR p.guardian_phone LIKE ${"%" + digits}) AND p.status = 'active' LIMIT 12`);
    for (const x of r) add(toHit(x, "Phone", full ? 90 : 60));
  }

  // 4. Email
  if (q.includes("@")) {
    const r = await rows<Row>(sql`SELECT ${PERSON_COLS} FROM persons p WHERE lower(p.email) = ${q.toLowerCase()} AND p.status = 'active' LIMIT 5`);
    for (const x of r) add(toHit(x, "Email", 90));
  }

  // 5. Name: substring or trigram similarity (handles Srinivas / Sreenivas / Shrinivaas)
  if (/[a-zA-Z]{2,}/.test(q) && !q.includes("@") && !n1) {
    const r = await rows<Row>(sql`
      SELECT ${PERSON_COLS}, similarity(p.full_name, ${q}) AS sim
      FROM persons p
      WHERE p.status = 'active' AND (p.full_name ILIKE ${"%" + q + "%"} OR similarity(p.full_name, ${q}) > 0.4)
      ORDER BY (p.full_name ILIKE ${q + "%"}) DESC, similarity(p.full_name, ${q}) DESC
      LIMIT ${limit}`);
    for (const x of r) add(toHit(x, "Name", 40 + Math.round((x.sim ?? 0) * 40)));
  }

  return [...hits.values()]
    .sort((a, b) => (b.type === "person" ? b.score : 80) - (a.type === "person" ? a.score : 80))
    .slice(0, limit);
}
