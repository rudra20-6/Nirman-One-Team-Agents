/**
 * Live activity: anything worth showing on the admin side as it happens (a beneficiary signs up on a portal,
 * a bulk upload lands, a manager messages someone, a steward merges two records).
 * Each event is written to the audit log (so it survives restarts and is tamper-evident) and pushed to open
 * browser tabs over Server-Sent Events (/api/live).
 */
import { EventEmitter } from "node:events";
import { desc, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db/client";
import { audit } from "./audit";

export type LiveKind = "signup" | "import" | "message" | "merge" | "outreach" | "record";

export interface LiveEvent {
  id: string;
  at: string;
  kind: LiveKind;
  title: string;
  detail?: string;
  n1Id?: string;
  program?: string;
  actor?: string;
}

const g = globalThis as unknown as { __n1bus?: EventEmitter };
export const bus: EventEmitter = (g.__n1bus ??= (() => {
  const e = new EventEmitter();
  e.setMaxListeners(200);
  return e;
})());

const ACTION_KIND: Record<string, LiveKind> = {
  "signup.portal": "signup",
  "import.commit": "import",
  "import.commit.live": "import",
  "message.send": "message",
  "review.merge": "merge",
  "review.separate": "merge",
  "outreach.update": "outreach",
  "person.create": "record",
  "person.update": "record",
};

/** Write to the audit log and push to everyone watching. */
export async function announce(actor: string, action: keyof typeof ACTION_KIND | string, ev: Omit<LiveEvent, "id" | "at" | "kind" | "actor">, payload: Record<string, unknown> = {}) {
  await audit(actor, action, ev.n1Id ? "person" : "system", ev.n1Id ?? null, { ...payload, title: ev.title, detail: ev.detail, program: ev.program });
  const e: LiveEvent = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, at: new Date().toISOString(), kind: ACTION_KIND[action] ?? "record", actor, ...ev };
  bus.emit("event", e);
  return e;
}

/** Recent activity from the audit log, newest first, for the first paint of the feed. */
export async function recentActivity(limit = 14): Promise<LiveEvent[]> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.auditLog)
    .where(inArray(schema.auditLog.action, Object.keys(ACTION_KIND)))
    .orderBy(desc(schema.auditLog.id))
    .limit(limit);
  return rows.map((r) => {
    const p = r.payload as Record<string, unknown>;
    const counts = p.counts as Record<string, number> | undefined;
    return {
      id: String(r.id),
      at: r.createdAt.toISOString(),
      kind: ACTION_KIND[r.action] ?? "record",
      title: (p.title as string) ?? (r.action === "import.commit" ? `Imported ${p.file}` : r.action),
      detail: (p.detail as string) ?? (counts ? `${counts.new ?? 0} new · ${counts.linked ?? 0} linked · ${counts.review ?? 0} to review` : undefined),
      n1Id: r.entity === "person" ? (r.entityId ?? undefined) : undefined,
      program: (p.program as string) ?? (p.portal as string) ?? undefined,
      actor: r.actor,
    };
  });
}
