import { desc } from "drizzle-orm";
import { ShieldCheck, ShieldWarning } from "@phosphor-icons/react/dist/ssr";
import { getDb, schema } from "@/db/client";
import { requireStaff } from "@/lib/session";
import { verifyAudit } from "@/lib/audit";
import { Pagination, getPaging } from "@/components/ui/pagination";
import { PageHeader, Panel, Table, N1, fmt } from "@/components/ui/kit";

export default async function Audit({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireStaff(["admin", "steward"]);
  const { page, size, offset } = getPaging(await searchParams);
  const db = await getDb();
  const [v, list] = await Promise.all([verifyAudit(), db.select().from(schema.auditLog).orderBy(desc(schema.auditLog.id)).limit(size).offset(offset)]);
  return (
    <>
      <PageHeader eyebrow="Audit trail" title="Who did what" lede="Every import, merge, message, rule change and data export is written to an append-only log. Each entry contains a fingerprint of the one before it, so changing or deleting a past entry is detectable." />
      <Panel className="mb-6">
        <div className="flex items-center gap-3">
          {v.ok ? <ShieldCheck size={28} weight="fill" className="text-good" /> : <ShieldWarning size={28} weight="fill" className="text-bad" />}
          <div>
            <div className="font-medium">{v.ok ? `Chain intact: ${fmt(v.entries)} entries verified` : `Chain broken at entry ${v.brokenAt}`}</div>
            <div className="text-[12px] text-muted">Recomputed from the first entry each time this page loads (SHA-256).</div>
          </div>
        </div>
      </Panel>
      <Panel pad={false}>
        <Table>
          <thead>
            <tr>
              <th>#</th>
              <th>When</th>
              <th>Who</th>
              <th>Action</th>
              <th>On</th>
              <th>Fingerprint</th>
            </tr>
          </thead>
          <tbody>
            {list.map((a) => (
              <tr key={a.id}>
                <td className="font-mono text-[11px] text-muted">{a.id}</td>
                <td className="font-mono text-[11px] whitespace-nowrap text-ink-2">{a.createdAt.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</td>
                <td className="text-[12px]">{a.actor}</td>
                <td className="font-mono text-[12px]">{a.action}</td>
                <td className="text-[12px]">{a.entity === "person" && a.entityId ? <N1 id={a.entityId} /> : <span className="text-muted">{a.entity}{a.entityId ? ` ${a.entityId}` : ""}</span>}</td>
                <td className="font-mono text-[10.5px] text-faint">{a.hash.slice(0, 12)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
        <Pagination path="/audit" page={page} size={size} total={v.entries} />
      </Panel>
    </>
  );
}
