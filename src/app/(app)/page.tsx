import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { requireStaff, canSeePII } from "@/lib/session";
import { headline, lifecycleFlows, mostScattered, programStatus, recordsPerPortal, outreachByRule } from "@/lib/stats";
import { recentActivity } from "@/lib/live";
import { ENROLLMENT_STATUS_LABEL } from "@/lib/programs";
import { getPrograms } from "@/lib/programs-db";
import { RULE_BY_ID } from "@/lib/outreach-rules";
import { maskPhone } from "@/lib/normalize";
import { Panel, PanelTitle, SigCard, fmt, pct, N1, ProgramChip, fmtDate, btnClass, cx } from "@/components/ui/kit";
import { LifecycleSankey } from "@/components/charts/lifecycle-sankey";
import { ActivityFeed } from "@/components/shell/activity-feed";

const STATUS_ORDER = ["applied", "active", "completed", "placed", "left_job", "dropped"];
const STATUS_FILL: Record<string, string> = {
  applied: "#c9ccd2",
  active: "#254fad",
  completed: "#1d7a46",
  placed: "#0a2e0e",
  left_job: "#a86a00",
  dropped: "#b42318",
};

const greet = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
};

export default async function Overview() {
  const staff = await requireStaff();
  const [h, flows, status, perPortal, story, activity, rules, allPrograms] = await Promise.all([
    headline(),
    lifecycleFlows(),
    programStatus(),
    recordsPerPortal(),
    canSeePII(staff) ? mostScattered() : null,
    recentActivity(16),
    outreachByRule(),
    getPrograms(true),
  ]);
  const progMap = Object.fromEntries(allPrograms.map((p) => [p.code, p]));
  const activePrograms = allPrograms.filter((p) => p.code !== "HELPLINE");
  const dupes = h.records - h.people;
  const own = staff.role === "manager" && staff.program ? RULE_BY_ID && rules.filter((r) => RULE_BY_ID[r.rule_id]?.owner === staff.program) : rules;
  const mine = own.reduce((a, b) => a + b.n, 0);

  const cards: { tone: "peach" | "mint" | "yellow" | "cream"; label: string; value: number; sub: string; share: number; h: string }[] = [
    { tone: "peach", label: "Unique people (N1 IDs)", value: h.people, sub: `${fmt(h.enrolments)} programme enrolments`, share: h.people / h.records, h: "min-h-[230px]" },
    { tone: "mint", label: "Portal records joined", value: h.records, sub: `${pct(dupes / h.records)} were repeats of someone`, share: 1, h: "min-h-[170px]" },
    { tone: "yellow", label: "In 2 or more programs", value: h.multi, sub: "journeys you could not see before", share: h.multi / h.people, h: "min-h-[260px]" },
    { tone: "cream", label: "Matches for a steward to check", value: h.review, sub: "uncertain duplicates, never merged blindly", share: h.review / h.records, h: "min-h-[190px]" },
  ];

  return (
    <div className="pb-8">
      <section className="settle pt-8 pb-14">
        <div className="mb-5 text-[13px] font-medium text-muted">
          {fmtDate(new Date().toISOString().slice(0, 10))} · {staff.name}
        </div>
        <h1 className="max-w-[20ch] text-[3rem] leading-[1.08] tracking-[-0.02em] text-ink">
          {greet()}, {staff.name.split(" ")[0]}.
        </h1>
        <p className="mt-5 max-w-[60ch] text-[17px] leading-relaxed text-ink-2">
          Today there are <span className="font-medium text-ink">{fmt(mine)} people to reach out to</span> and <span className="font-medium text-ink">{fmt(h.review)} possible matches</span> waiting for a steward to check.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/reach-out" className={cx(btnClass("primary"), "h-12 px-6 text-[15px]")}>
            Open the reach-out lists <ArrowRight size={15} />
          </Link>
          <Link href="/ask" className={cx(btnClass("secondary"), "h-12 px-6 text-[15px]")}>
            Ask a question
          </Link>
        </div>
      </section>

      <SigCard tone="coral" className="mb-6 grid gap-10 p-10 lg:grid-cols-[1.2fr_1fr] lg:p-12">
        <div className="flex flex-col">
          <div className="text-[13px] font-medium text-white/75">Next up · {staff.role === "manager" && staff.program ? `${progMap[staff.program]?.shortName ?? staff.program} team` : "all teams"}</div>
          <div className="mt-6 text-[2.25rem] leading-[1.15] tracking-[-0.015em]">
            {fmt(mine)} people are waiting for someone to reach out.
          </div>
          <p className="mt-4 max-w-[46ch] text-[15px] leading-relaxed text-white/80">Each one has a reason, the program they fit, and a batch with free seats near them. Send an SMS or email without leaving the page.</p>
          <div className="mt-auto pt-10">
            <Link href="/reach-out" className="inline-flex h-12 items-center gap-2 rounded-[10px] border border-white px-6 text-[15px] font-medium text-white transition-colors hover:bg-white/10">
              Start reaching out <ArrowRight size={15} />
            </Link>
          </div>
        </div>
        <div className="rounded-[10px] bg-white/10 p-2">
          <div className="px-3 py-2 text-[12.5px] text-white/70">Biggest lists right now</div>
          {own.slice(0, 5).map((r, i) => (
            <Link key={r.rule_id} href={`/reach-out?rule=${r.rule_id}&team=${RULE_BY_ID[r.rule_id]?.owner ?? "ALL"}`} className="flex items-center gap-3 rounded-[8px] px-3 py-2.5 text-[14px] transition-colors hover:bg-white/10">
              <span className="w-5 font-mono text-[12px] text-white/60">{String(i + 1).padStart(2, "0")}</span>
              <span className="min-w-0 flex-1 truncate">{RULE_BY_ID[r.rule_id]?.title ?? r.rule_id}</span>
              <span className="font-mono text-white">{fmt(r.n)}</span>
            </Link>
          ))}
        </div>
      </SigCard>

      <div className="mb-14 columns-1 gap-6 sm:columns-2 lg:columns-4">
        {cards.map((c) => (
          <SigCard key={c.label} tone={c.tone} className={cx("mb-6 flex break-inside-avoid flex-col p-6", c.h)}>
            <div className="text-[14px] font-medium">{c.label}</div>
            <div className="mt-auto pt-8 text-[3.25rem] leading-none tracking-[-0.03em] tabular">{fmt(c.value)}</div>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-ink/10">
              <div className="h-full rounded-full bg-ink" style={{ width: `${Math.max(2, Math.min(100, c.share * 100))}%` }} />
            </div>
            <div className="mt-2 text-[12.5px] text-ink/70">{c.sub}</div>
          </SigCard>
        ))}
      </div>

      <div className="mb-14 grid gap-6 xl:grid-cols-[1fr_380px]">
        <Panel>
          <PanelTitle note="Each person counted once, whatever number of records they had. Hover a band for numbers.">From school to a job</PanelTitle>
          <LifecycleSankey flows={flows} />
        </Panel>
        <SigCard tone="dark" className="flex flex-col p-6 xl:max-h-[560px]">
          <div id="activity" className="scroll-mt-24" />
          <h2 className="text-[1.25rem] text-white">Live activity</h2>
          <p className="mt-1 mb-5 text-[13px] text-white/60">Sign-ups on the portals, uploads, messages</p>
          <div className="thin-scroll min-h-0 flex-1 overflow-y-auto pr-1">
            <ActivityFeed initial={activity} dark />
          </div>
        </SigCard>
      </div>

      <div className="mb-14 grid gap-6 lg:grid-cols-2">
        <Panel>
          <PanelTitle note="Records per portal, and how many distinct people they turned out to be">Before and after</PanelTitle>
          <table className="w-full text-[14px]">
            <thead>
              <tr className="text-left text-[12px] text-muted">
                <th className="pb-2 font-medium">Portal</th>
                <th className="pb-2 text-right font-medium">Records</th>
                <th className="pb-2 text-right font-medium">People</th>
                <th className="w-[36%] pb-2 pl-4 font-medium">Already known elsewhere</th>
              </tr>
            </thead>
            <tbody>
              {allPrograms.filter((p) => perPortal.some((x) => x.portal === p.code)).map((p) => {
                const r = perPortal.find((x) => x.portal === p.code)!;
                return (
                  <tr key={p.code} className="border-t border-rule">
                    <td className="py-2.5">
                      <ProgramChip code={p.code} label={p.name.split(" (")[0]} color={p.color} />
                    </td>
                    <td className="py-2.5 text-right tabular">{fmt(r.records)}</td>
                    <td className="py-2.5 text-right tabular">{fmt(r.people)}</td>
                    <td className="py-2.5 pl-4">
                      <OverlapBar portal={p.code} flows={flows} people={r.people} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>

        {story && (
          <SigCard tone="cream" className="p-6">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[1.25rem] leading-tight">One person, before Nirmaan One</h2>
                <p className="mt-1 text-[13px] text-ink/65">
                  {story.records} records in {story.portals} portals, under different IDs and spellings
                </p>
              </div>
              <Link href={`/people/${story.n1_id}`} className="flex shrink-0 items-center gap-1 text-[13px] font-medium text-ink underline-offset-2 hover:underline">
                Open profile <ArrowRight size={12} />
              </Link>
            </div>
            <ul className="space-y-2">
              {story.recs.slice(0, 6).map((r) => (
                <li key={r.portal + r.portal_record_id} className="grid grid-cols-[100px_1fr_auto] items-center gap-3 rounded-[8px] bg-white/75 px-3 py-2">
                  <ProgramChip code={r.portal} />
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-medium">{r.name}</span>
                    <span className="block truncate font-mono text-[11px] text-muted">
                      {r.portal_record_id} · {r.dob ?? "no DOB"} · {r.phone ? maskPhone(r.phone) : "no phone"}
                    </span>
                  </span>
                  <span className="text-right font-mono text-[11px] text-muted">{r.match_rule === "new" ? "first seen" : r.match_score ? `linked · ${(r.match_score * 100).toFixed(1)}%` : r.match_rule}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex items-center gap-2 border-t border-ink/15 pt-4 text-[14px]">
              <span className="text-ink/65">is one person:</span>
              <N1 id={story.n1_id} />
              <span className="font-medium">{story.full_name}</span>
            </div>
          </SigCard>
        )}
      </div>

      <Panel>
        <PanelTitle note="Enrolments by current status. Bars are scaled per program.">Programs at a glance</PanelTitle>
        <div className="mb-5 flex flex-wrap gap-x-5 gap-y-1">
          {STATUS_ORDER.map((s) => (
            <span key={s} className="flex items-center gap-1.5 text-[13px] text-ink-2">
              <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: STATUS_FILL[s] }} />
              {ENROLLMENT_STATUS_LABEL[s]}
            </span>
          ))}
        </div>
        <div className="space-y-4">
          {activePrograms.map((prog) => {
            const code = prog.code;
            const parts = STATUS_ORDER.map((s) => ({ s, n: status.find((x) => x.program === code && x.status === s)?.n ?? 0 })).filter((x) => x.n > 0);
            const total = parts.reduce((a, b) => a + b.n, 0);
            return (
              <div key={code} className="grid grid-cols-[150px_1fr_80px] items-center gap-4">
                <Link href={`/stats?program=${code}`}>
                  <ProgramChip code={code} label={progMap[code]?.shortName ?? code} color={progMap[code]?.color} />
                </Link>
                <div className="flex h-[22px] w-full gap-[2px]">
                  {total === 0 ? (
                    <div className="flex h-full w-full items-center rounded-[4px] bg-paper px-2 text-[11px] text-muted">No enrolments yet</div>
                  ) : (
                    parts.map((p, i) => (
                      <div
                        key={p.s}
                        title={`${ENROLLMENT_STATUS_LABEL[p.s]}: ${fmt(p.n)} (${pct(p.n / total)})`}
                        className="flex items-center overflow-hidden"
                        style={{ width: `${(p.n / total) * 100}%`, background: STATUS_FILL[p.s], borderRadius: `${i === 0 ? 4 : 0}px ${i === parts.length - 1 ? 4 : 0}px ${i === parts.length - 1 ? 4 : 0}px ${i === 0 ? 4 : 0}px` }}
                      >
                        {p.n / total > 0.09 && <span className="px-1.5 font-mono text-[11px] text-white/95">{pct(p.n / total)}</span>}
                      </div>
                    ))
                  )}
                </div>
                <div className="text-right font-mono text-[13px] text-ink-2 tabular">{fmt(total)}</div>
              </div>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}

/** Share of a portal's people who were already in an earlier stage (the overlap the old portals could not see). */
function OverlapBar({ portal, flows, people }: { portal: string; flows: { entry: string; course: string; outcome: string; n: number }[]; people: number }) {
  let known = 0;
  if (portal === "SKILLS") known = flows.filter((f) => f.course === "Skill centres" && f.entry === "School Adoption").reduce((a, b) => a + b.n, 0);
  else if (portal === "WIT") known = flows.filter((f) => f.course === "Women in Tech" && f.entry === "School Adoption").reduce((a, b) => a + b.n, 0);
  else if (portal === "HIRING") known = flows.filter((f) => f.outcome !== "Not in Impact Hiring" && (f.entry === "School Adoption" || f.course !== "No course yet")).reduce((a, b) => a + b.n, 0);
  const share = people ? known / people : 0;
  if (portal === "SCHOOL") return <span className="text-[13px] text-muted">first stage</span>;
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 flex-1 rounded-full bg-paper-2">
        <div className="h-1.5 rounded-full bg-ink" style={{ width: `${share * 100}%` }} />
      </div>
      <span className="w-9 text-right font-mono text-[12px] text-ink-2">{pct(share)}</span>
    </div>
  );
}
