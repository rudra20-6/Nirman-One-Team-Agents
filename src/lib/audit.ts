/** Append-only audit log. Each entry carries the hash of the previous one, so any edit or deletion breaks the chain. */
import crypto from "node:crypto";
import { desc, asc } from "drizzle-orm";
import { getDb, schema } from "@/db/client";

/** Stable JSON: keys sorted at every level (Postgres jsonb does not keep key order, so the hash must not depend on it). */
function canon(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canon).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v as object).filter((k) => (v as Record<string, unknown>)[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canon((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v ?? null);
}

const g = globalThis as unknown as { __n1audit?: Promise<unknown> };

/** Appends are serialised so two writers never chain onto the same previous hash. */
export function audit(actor: string, action: string, entity: string, entityId: string | null, payload: Record<string, unknown> = {}): Promise<void> {
  const run = (g.__n1audit ?? Promise.resolve()).catch(() => {}).then(() => append(actor, action, entity, entityId, payload));
  g.__n1audit = run;
  return run;
}

async function append(actor: string, action: string, entity: string, entityId: string | null, payload: Record<string, unknown>) {
  const db = await getDb();
  const [last] = await db.select({ hash: schema.auditLog.hash }).from(schema.auditLog).orderBy(desc(schema.auditLog.id)).limit(1);
  const prevHash = last?.hash ?? "GENESIS";
  const createdAt = new Date();
  const hash = crypto.createHash("sha256").update(canon({ prevHash, actor, action, entity, entityId, payload, t: createdAt.toISOString() })).digest("hex");
  await db.insert(schema.auditLog).values({ actor, action, entity, entityId, payload, prevHash, hash, createdAt });
}

/** Recomputes the chain. Returns the first broken entry, if any. */
export async function verifyAudit(): Promise<{ ok: boolean; entries: number; brokenAt?: number }> {
  const db = await getDb();
  const rows = await db.select().from(schema.auditLog).orderBy(asc(schema.auditLog.id));
  let prev = "GENESIS";
  for (const r of rows) {
    const h = crypto
      .createHash("sha256")
      .update(canon({ prevHash: prev, actor: r.actor, action: r.action, entity: r.entity, entityId: r.entityId, payload: r.payload, t: r.createdAt.toISOString() }))
      .digest("hex");
    if (r.prevHash !== prev || r.hash !== h) return { ok: false, entries: rows.length, brokenAt: r.id };
    prev = r.hash;
  }
  return { ok: true, entries: rows.length };
}
