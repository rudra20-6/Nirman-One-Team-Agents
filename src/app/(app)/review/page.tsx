import Link from "next/link";
import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { requireStaff, canSeePII } from "@/lib/session";
import { maskPhone, districtLabel } from "@/lib/normalize";
import { PageHeader, Empty, Panel, ProgramChip, N1, fmt, btnClass } from "@/components/ui/kit";
import { ReviewActions } from "@/components/review/actions";

const PAGE = 15;

interface Rv {
  id: number;
  score: number;
  breakdown: { levels: { field: string; level: string; weight: number; detail?: string }[]; blockers: string[]; weight: number };
  candidate_n1: string;
  provisional_n1: string | null;
  portal: string;
  portal_record_id: string;
  norm: Record<string, string | null>;
  cand: Record<string, string | null> | null;
  cand_programs: string[] | null;
}

const FIELDS: [string, string, (v: string | null) => string][] = [
  ["fullName", "Name", (v) => v ?? "—"],
  ["dob", "Born", (v) => v ?? "—"],
  ["phone", "Mobile", (v) => maskPhone(v) || "—"],
  ["guardianName", "Guardian", (v) => v ?? "—"],
  ["district", "District", (v) => districtLabel(v) || "—"],
];

export default async function Review({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const staff = await requireStaff(["admin", "steward", "manager"]);
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const pii = canSeePII(staff);
  const [{ n }] = await rows<{ n: number }>(sql`SELECT count(*)::int AS n FROM match_reviews WHERE status = 'open'`);
  const list = await rows<Rv>(sql`
    SELECT r.id, r.score, r.breakdown, r.candidate_n1, r.provisional_n1, s.portal, s.portal_record_id, s.norm,
      jsonb_build_object('fullName', c.full_name, 'dob', c.dob::text, 'phone', c.phone, 'guardianName', c.guardian_name, 'district', c.district) AS cand,
      (SELECT array_agg(DISTINCT e.program) FROM enrollments e WHERE e.n1_id = r.candidate_n1) AS cand_programs
    FROM match_reviews r JOIN source_records s ON s.id = r.source_record_id JOIN persons c ON c.n1_id = r.candidate_n1
    WHERE r.status = 'open' ORDER BY r.score DESC, r.id LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`);
  const decided = await rows<{ status: string; n: number }>(sql`SELECT status, count(*)::int AS n FROM match_reviews WHERE status <> 'open' GROUP BY 1`);

  return (
    <>
      <PageHeader
        eyebrow="Match review"
        title={`${fmt(n)} possible duplicates`}
        lede="The system links records on its own when it is very sure (95%+) and never merges when something clearly differs, such as a different date of birth. These fall in between. A person decides; every decision is in the audit trail."
        actions={decided.length > 0 && <span className="text-[12px] text-muted">Decided so far: {decided.map((d) => `${d.n} ${d.status}`).join(", ")}</span>}
      />
      {!pii ? (
        <Empty title="Not available for funder accounts" />
      ) : list.length === 0 ? (
        <Empty title="Queue is clear">Nothing waiting. New uploads and sign-ups that look like someone already known will appear here.</Empty>
      ) : (
        <div className="space-y-4">
          {list.map((r) => (
            <Panel key={r.id} pad={false}>
              <div className="grid gap-0 lg:grid-cols-[1fr_1fr_320px]">
                <div className="border-b border-rule p-5 lg:border-r lg:border-b-0">
                  <div className="eyebrow mb-2">New record · {r.portal_record_id}</div>
                  <div className="mb-3">
                    <ProgramChip code={r.portal} />
                  </div>
                  <Compare a={r.norm} b={r.cand} side="a" />
                </div>
                <div className="border-b border-rule p-5 lg:border-r lg:border-b-0">
                  <div className="eyebrow mb-2 flex items-center gap-2">
                    Already in the registry · <N1 id={r.candidate_n1} />
                  </div>
                  <div className="mb-3 flex gap-1">{r.cand_programs?.map((p) => <ProgramChip key={p} code={p} />)}</div>
                  <Compare a={r.norm} b={r.cand} side="b" />
                </div>
                <div className="p-5">
                  <div className="flex items-baseline justify-between">
                    <span className="eyebrow">Why it is uncertain</span>
                    <span className="font-mono text-[12px] text-ink-2">{(r.score * 100).toFixed(1)}%</span>
                  </div>
                  <ul className="mt-2 space-y-1">
                    {r.breakdown.levels.map((l) => (
                      <li key={l.field} className="flex items-center gap-2 text-[12px]">
                        <span className="w-[62px] shrink-0 text-muted">{l.field}</span>
                        <span className="flex h-[6px] flex-1 items-center">
                          <span className="relative h-[6px] w-full rounded-full bg-paper-2">
                            <span className="absolute top-0 h-[6px] rounded-full" style={{ background: l.weight >= 0 ? "#1d7a46" : "#b03a2e", width: `${Math.min(50, (Math.abs(l.weight) / 12) * 50)}%`, left: l.weight >= 0 ? "50%" : undefined, right: l.weight < 0 ? "50%" : undefined }} />
                            <span className="absolute top-[-2px] left-1/2 h-[10px] w-px bg-rule-strong" />
                          </span>
                        </span>
                        <span className="w-9 text-right font-mono text-[11px] text-ink-2">{l.weight > 0 ? "+" : ""}{l.weight}</span>
                      </li>
                    ))}
                  </ul>
                  {r.breakdown.blockers.length > 0 && <p className="mt-2 text-[12px] text-warn">{r.breakdown.blockers.join("; ")}</p>}
                  <ReviewActions id={r.id} />
                </div>
              </div>
            </Panel>
          ))}
          <div className="flex justify-between text-[12px] text-muted">
            <span>
              {fmt((page - 1) * PAGE + 1)}–{fmt(Math.min(page * PAGE, n))} of {fmt(n)}
            </span>
            <span className="flex gap-2">
              {page > 1 && (
                <Link className={btnClass("secondary", "sm")} href={`/review?page=${page - 1}`}>
                  ← Previous
                </Link>
              )}
              {page * PAGE < n && (
                <Link className={btnClass("secondary", "sm")} href={`/review?page=${page + 1}`}>
                  Next →
                </Link>
              )}
            </span>
          </div>
        </div>
      )}
    </>
  );
}

function Compare({ a, b, side }: { a: Record<string, string | null>; b: Record<string, string | null> | null; side: "a" | "b" }) {
  const own = side === "a" ? a : (b ?? {});
  const other = side === "a" ? (b ?? {}) : a;
  return (
    <dl className="space-y-1.5">
      {FIELDS.map(([k, label, f]) => {
        const same = (own[k] ?? "").toString().toLowerCase() === (other[k] ?? "").toString().toLowerCase();
        return (
          <div key={k} className="grid grid-cols-[70px_1fr] items-baseline gap-2">
            <dt className="eyebrow">{label}</dt>
            <dd className={same ? "text-[13px] text-ink" : "rounded-[4px] bg-saffron-soft px-1 text-[13px] font-medium text-[#7a3d0c]"}>{f(own[k] ?? null)}</dd>
          </div>
        );
      })}
    </dl>
  );
}
