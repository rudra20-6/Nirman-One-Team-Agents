import { Pagination, getPaging } from "@/components/ui/pagination";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { requireStaff } from "@/lib/session";
import { deliveryMode } from "@/lib/messaging";
import { maskPhone } from "@/lib/normalize";
import { PageHeader, Panel, Table, N1, StatusPill, Empty, Chip, fmt } from "@/components/ui/kit";

export default async function Outbox({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireStaff(["admin", "manager", "steward"]);
  const sp = await searchParams;
  const n1 = sp.n1 ?? "";
  const { page, size, offset } = getPaging(sp);
  const list = await rows<{ id: number; n1_id: string; full_name: string; channel: string; to_address: string; subject: string | null; body: string; status: string; provider: string; sent_by: string | null; created_at: string; error: string | null }>(sql`
    SELECT m.id, m.n1_id, p.full_name, m.channel, m.to_address, m.subject, m.body, m.status, m.provider, m.sent_by, m.created_at, m.error
    FROM messages m JOIN persons p ON p.n1_id = m.n1_id ${n1 ? sql`WHERE m.n1_id = ${n1}` : sql``} ORDER BY m.id DESC LIMIT ${size} OFFSET ${offset}`);
  const [c] = await rows<{ total: number; shown: number; sent: number; logged: number; failed: number }>(sql`
    SELECT count(*)::int AS total, count(*) FILTER (WHERE ${n1 ? sql`n1_id = ${n1}` : sql`true`})::int AS shown, count(*) FILTER (WHERE status='sent')::int AS sent, count(*) FILTER (WHERE status='logged')::int AS logged, count(*) FILTER (WHERE status='failed')::int AS failed FROM messages`);
  const mode = deliveryMode();
  return (
    <>
      <PageHeader eyebrow="Outbox" title="Messages sent from the platform" lede="Every email and SMS to a beneficiary, who sent it, and what happened. Messages are also on the person's profile." />
      <div className="mb-5 flex flex-wrap items-center gap-3 text-[12.5px]">
        <Chip tone={mode.email === "smtp" ? "good" : "warn"}>Email: {mode.email === "smtp" ? "live via SMTP" : "outbox only (set SMTP_HOST to send)"}</Chip>
        <Chip tone={mode.sms === "gateway" ? "good" : "warn"}>SMS: {mode.sms === "gateway" ? "live via gateway" : "outbox only (set SMS_WEBHOOK_URL to send)"}</Chip>
        <span className="text-muted">
          {fmt(c.total)} total · {fmt(c.sent)} delivered · {fmt(c.logged)} in outbox · {fmt(c.failed)} failed
        </span>
        {n1 && (
          <Link href="/outbox" className="text-brand underline">
            Show all
          </Link>
        )}
      </div>
      {list.length === 0 ? (
        <Empty title="Nothing sent yet">Select people on the Reach out tab and press Message.</Empty>
      ) : (
        <Panel pad={false}>
          <Table>
            <thead>
              <tr>
                <th>When</th>
                <th>To</th>
                <th>Channel</th>
                <th>Message</th>
                <th>Sent by</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {list.map((m) => (
                <tr key={m.id} className="align-top">
                  <td className="font-mono text-[11px] whitespace-nowrap text-muted">{new Date(m.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</td>
                  <td>
                    <div className="font-medium">{m.full_name}</div>
                    <N1 id={m.n1_id} className="!text-[10.5px]" />
                    <div className="mt-0.5 font-mono text-[11px] text-muted">{m.channel === "sms" ? maskPhone(m.to_address) : m.to_address}</div>
                  </td>
                  <td className="text-[12px] uppercase">{m.channel}</td>
                  <td className="max-w-[420px]">
                    {m.subject && <div className="text-[12.5px] font-medium">{m.subject}</div>}
                    <p className="line-clamp-3 text-[12px] whitespace-pre-wrap text-ink-2">{m.body}</p>
                  </td>
                  <td className="text-[12px] text-muted">{m.sent_by}</td>
                  <td>
                    <StatusPill status={m.status} />
                    {m.error && <div className="mt-1 text-[11px] text-bad">{m.error}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pagination path="/outbox" params={{ n1 }} page={page} size={size} total={c.shown} />
        </Panel>
      )}
    </>
  );
}
