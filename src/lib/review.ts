/** Steward decisions on uncertain matches. A merge is reversible in the audit trail: nothing is deleted, the provisional ID is kept as "merged into". */
import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { invalidateContext } from "./import/ingest";
import { computeOutreach } from "./outreach";
import { announce } from "./live";

export async function decideReview(reviewId: number, decision: "merge" | "separate", actor: { email: string; name: string }, note?: string) {
  const db = await getDb();
  const [rv] = (await db.execute(sql`SELECT r.*, p.full_name AS prov_name FROM match_reviews r LEFT JOIN persons p ON p.n1_id = r.provisional_n1 WHERE r.id = ${reviewId}`)).rows as {
    id: number;
    status: string;
    candidate_n1: string;
    provisional_n1: string | null;
    source_record_id: number;
    score: number;
    prov_name: string | null;
  }[];
  if (!rv) throw new Error("Review not found");
  if (rv.status !== "open") throw new Error(`Already decided (${rv.status})`);
  const { candidate_n1: keep, provisional_n1: drop } = rv;

  if (decision === "separate") {
    await db.execute(sql`UPDATE match_reviews SET status = 'separate', decided_by = ${actor.email}, decided_at = now() WHERE id = ${reviewId}`);
    await db.execute(sql`UPDATE source_records SET match_rule = 'steward_separate' WHERE id = ${rv.source_record_id}`);
    await announce(actor.email, "review.separate", { title: `${actor.name} kept ${rv.prov_name ?? "a record"} separate`, detail: `Not the same person as ${keep}${note ? ` · ${note}` : ""}`, n1Id: drop ?? keep }, { reviewId });
    return { merged: false };
  }

  if (!drop) throw new Error("Nothing to merge");
  await db.transaction(async (tx) => {
    // outreach is one row per person and rule: drop the provisional person's, they are recomputed for the survivor below
    await tx.execute(sql`DELETE FROM outreach WHERE n1_id = ${drop}`);
    await tx.execute(sql`UPDATE source_records SET n1_id = ${keep}, match_rule = CASE WHEN id = ${rv.source_record_id} THEN 'steward_merge' ELSE match_rule END WHERE n1_id = ${drop}`);
    await tx.execute(sql`UPDATE enrollments SET n1_id = ${keep}, updated_at = now() WHERE n1_id = ${drop}`);
    await tx.execute(sql`UPDATE events SET n1_id = ${keep} WHERE n1_id = ${drop}`);
    await tx.execute(sql`UPDATE messages SET n1_id = ${keep} WHERE n1_id = ${drop}`);
    // keep the better contact details / education of the two (the merged-away record may be newer)
    await tx.execute(sql`
      UPDATE persons k SET
        phone = COALESCE(CASE WHEN d.contact_as_of > k.contact_as_of OR k.phone IS NULL THEN d.phone END, k.phone),
        email = COALESCE(CASE WHEN d.contact_as_of > k.contact_as_of OR k.email IS NULL THEN d.email END, k.email),
        guardian_name = COALESCE(k.guardian_name, d.guardian_name),
        guardian_phone = COALESCE(k.guardian_phone, d.guardian_phone),
        city = COALESCE(k.city, d.city), pincode = COALESCE(k.pincode, d.pincode),
        degree = COALESCE(k.degree, d.degree), passout_year = COALESCE(k.passout_year, d.passout_year),
        contact_as_of = GREATEST(k.contact_as_of, d.contact_as_of), updated_at = now()
      FROM persons d WHERE k.n1_id = ${keep} AND d.n1_id = ${drop}`);
    await tx.execute(sql`UPDATE persons SET status = 'merged', merged_into = ${keep}, updated_at = now() WHERE n1_id = ${drop}`);
    await tx.execute(sql`UPDATE match_reviews SET status = 'merged', decided_by = ${actor.email}, decided_at = now() WHERE id = ${reviewId}`);
    // other open reviews that pointed at either ID now point at the survivor
    await tx.execute(sql`UPDATE match_reviews SET candidate_n1 = ${keep} WHERE candidate_n1 = ${drop} AND status = 'open'`);
    await tx.execute(sql`UPDATE match_reviews SET provisional_n1 = ${keep} WHERE provisional_n1 = ${drop} AND status = 'open'`);
  });
  invalidateContext();
  await computeOutreach([keep]);
  await announce(actor.email, "review.merge", { title: `${actor.name} merged ${rv.prov_name ?? drop} into ${keep}`, detail: `Match ${(rv.score * 100).toFixed(1)}%${note ? ` · ${note}` : ""}`, n1Id: keep }, { reviewId, from: drop, into: keep });
  return { merged: true, into: keep };
}
