import Link from "next/link";
import { sql, type SQL } from "drizzle-orm";
import { rows } from "@/db/client";
import { requireStaff, canSeePII, canEdit } from "@/lib/session";
import { RULES } from "@/lib/outreach";
import { PROGRAMS, programName } from "@/lib/programs";
import { deliveryMode } from "@/lib/messaging";
import { PageHeader, Panel, ProgramDot, TabLinks, fmt, pct, cx, Empty, btnClass } from "@/components/ui/kit";
import { OutreachTable, type OutreachItem } from "@/components/outreach/outreach-table";
import { RecomputeButton } from "@/components/outreach/recompute-button";

const PAGE = 50;
const OWNERS = ["SCHOOL", "SKILLS", "WIT", "HIRING"];

export default async function ReachOut({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const staff = await requireStaff();
  const sp = await searchParams;
  const owner = sp.team ?? (staff.role === "manager" && staff.program ? staff.program : "ALL");
  const rule = sp.rule ?? "";
  const status = sp.status ?? "open";
  const prio = sp.priority ?? "";
  const kind = sp.kind ?? "";
  const page = Math.max(1, Number(sp.page) || 1);

  const where: SQL[] = [];
  if (owner !== "ALL") where.push(sql`o.owner_program = ${owner}`);
  if (rule) where.push(sql`o.rule_id = ${rule}`);
  if (status !== "all") where.push(sql`o.status = ${status}`);
  if (prio) where.push(sql`o.priority = ${Number(prio)}`);
  if (kind) where.push(sql`o.kind = ${kind}`);
  const w = where.length ? sql`WHERE ${sql.join(where, sql` AND `)}` : sql``;
  const ownerOnly = owner !== "ALL" ? sql`WHERE owner_program = ${owner}` : sql``;

  const [summary, [{ total }], items, ids] = await Promise.all([
    rows<{ rule_id: string; status: string; n: number }>(sql`SELECT rule_id, status, count(*)::int AS n FROM outreach ${ownerOnly} GROUP BY 1, 2`),
    rows<{ total: number }>(sql`SELECT count(*)::int AS total FROM outreach o ${w}`),
    rows<OutreachItem>(sql`
      SELECT o.id, o.n1_id, o.rule_id, o.kind, o.reason, o.priority, o.status, o.suggested_batch_id, o.last_contacted_at, o.owner_program,
        p.full_name, p.gender, p.dob, p.district, (p.phone IS NOT NULL) AS has_phone, (p.email IS NOT NULL) AS has_email, (p.guardian_phone IS NOT NULL) AS has_guardian,
        b.course AS batch_course, b.start_date AS batch_start, b.capacity - (SELECT count(*) FROM enrollments e WHERE e.batch_id = b.id AND e.status IN ('applied','active'))::int AS seats_left
      FROM outreach o JOIN persons p ON p.n1_id = o.n1_id LEFT JOIN batches b ON b.id = o.suggested_batch_id
      ${w}
      ORDER BY o.priority, o.updated_at DESC, o.id
      LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`),
    rows<{ id: number }>(sql`SELECT o.id FROM outreach o ${w} ORDER BY o.priority, o.id LIMIT 2000`),
  ]);

  const rulesHere = RULES.filter((r) => owner === "ALL" || r.owner === owner);
  const stat = (r: string, s?: string) => summary.filter((x) => x.rule_id === r && (!s || x.status === s)).reduce((a, b) => a + b.n, 0);
  const qs = (over: Record<string, string>) => {
    const u = new URLSearchParams({ team: owner, rule, status, priority: prio, kind, ...over });
    for (const [k, v] of [...u]) if (!v || (k === "page" && v === "1")) u.delete(k);
    return `/reach-out?${u}`;
  };
  const mode = deliveryMode();
  const pii = canSeePII(staff);

  return (
    <>
      <PageHeader
        eyebrow="Reach out"
        title={owner === "ALL" ? "Who to contact, across programs" : `Who the ${programName(owner)} team should contact`}
        lede="Built from everyone's full journey. “Next step” moves people to the next program; “Support” catches people who need help. Each row says why, and suggests a batch with free seats near them."
        actions={canEdit(staff) && <RecomputeButton />}
      />

      <TabLinks
        value={owner}
        tabs={["ALL", ...OWNERS].map((o) => ({
          id: o,
          href: `/reach-out?team=${o}`,
          label: (
            <>
              {o !== "ALL" && <ProgramDot code={o} />}
              {o === "ALL" ? "All teams" : `${programName(o)} team`}
              {staff.program === o && <span className="text-[12px] text-muted">(you)</span>}
            </>
          ),
        }))}
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {rulesHere.map((r) => {
          const open = stat(r.id, "open");
          const done = stat(r.id, "enrolled");
          const touched = stat(r.id) - open;
          const active = rule === r.id;
          return (
            <Link
              key={r.id}
              href={qs({ rule: active ? "" : r.id, page: "1" })}
              className={cx("group rounded-[10px] border bg-panel p-4 transition-colors", active ? "border-brand ring-1 ring-brand" : "border-rule hover:border-rule-strong")}
            >
              <div className="flex items-center justify-between">
                <span className={cx("eyebrow", r.kind === "support" && "!text-bad")}>{r.kind === "support" ? "Support" : "Next step"}</span>
                <span className="font-mono text-[10px] text-faint">{r.id}</span>
              </div>
              <div className="mt-1.5 text-[13.5px] leading-snug font-medium text-ink">{r.title}</div>
              <div className="mt-3 flex items-end justify-between">
                <span className="font-display text-[26px] leading-none tabular">{fmt(open)}</span>
                <span className="text-right text-[11px] leading-tight text-muted">
                  {touched > 0 ? (
                    <>
                      {fmt(touched)} handled
                      <br />
                      {pct(done / Math.max(1, touched))} enrolled
                    </>
                  ) : (
                    "to contact"
                  )}
                </span>
              </div>
            </Link>
          );
        })}
      </div>

      <form action="/reach-out" className="mb-3 flex flex-wrap items-center gap-2">
        <input type="hidden" name="team" value={owner} />
        {rule && <input type="hidden" name="rule" value={rule} />}
        <select name="status" defaultValue={status} className="h-8 rounded-[7px] border border-rule-strong bg-panel px-2 text-[12.5px]">
          <option value="open">To contact</option>
          <option value="contacted">Contacted</option>
          <option value="enrolled">Enrolled</option>
          <option value="not_interested">Not interested</option>
          <option value="unreachable">Unreachable</option>
          <option value="all">Any status</option>
        </select>
        <select name="kind" defaultValue={kind} className="h-8 rounded-[7px] border border-rule-strong bg-panel px-2 text-[12.5px]">
          <option value="">Next step + support</option>
          <option value="next_step">Next step only</option>
          <option value="support">Support only</option>
        </select>
        <select name="priority" defaultValue={prio} className="h-8 rounded-[7px] border border-rule-strong bg-panel px-2 text-[12.5px]">
          <option value="">Any priority</option>
          <option value="1">High</option>
          <option value="2">Medium</option>
          <option value="3">Low</option>
        </select>
        <button className={btnClass("secondary", "sm")}>Filter</button>
        <span className="ml-auto text-[12px] text-muted">
          Email: <b className="font-medium text-ink-2">{mode.email === "smtp" ? "sends via SMTP" : "outbox only (no SMTP set)"}</b> · SMS:{" "}
          <b className="font-medium text-ink-2">{mode.sms === "gateway" ? "sends via gateway" : "outbox only"}</b>
        </span>
      </form>

      <Panel pad={false}>
        {!pii ? (
          <div className="p-6">
            <Empty title="Funder accounts see counts only">The cards above show how many people each rule found.</Empty>
          </div>
        ) : items.length === 0 ? (
          <div className="p-6">
            <Empty title="Nobody here">No one matches these filters. Try “Any status”, or another team.</Empty>
          </div>
        ) : (
          <OutreachTable items={items} allIds={ids.map((i) => i.id)} total={total} canEdit={canEdit(staff)} />
        )}
        {pii && total > PAGE && (
          <div className="flex items-center justify-between border-t border-rule px-4 py-3 text-[12px] text-muted">
            <span>
              {fmt((page - 1) * PAGE + 1)}–{fmt(Math.min(page * PAGE, total))} of {fmt(total)}
            </span>
            <span className="flex gap-2">
              {page > 1 && (
                <Link className={btnClass("secondary", "sm")} href={qs({ page: String(page - 1) })}>
                  ← Previous
                </Link>
              )}
              {page * PAGE < total && (
                <Link className={btnClass("secondary", "sm")} href={qs({ page: String(page + 1) })}>
                  Next →
                </Link>
              )}
            </span>
          </div>
        )}
      </Panel>
      <p className="mt-3 text-[11.5px] text-muted">
        Rules: {PROGRAMS.length} programs, {RULES.length} rules. People who withdrew referral consent never appear here. Items close themselves when the person enrols.
      </p>
    </>
  );
}
