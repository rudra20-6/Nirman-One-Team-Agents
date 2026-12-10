import Link from "next/link";
import { requireStaff } from "@/lib/session";
import { programName } from "@/lib/programs";
import { getPrograms } from "@/lib/programs-db";
import { headline, programStatus } from "@/lib/stats";
import { enrolmentsByYear, schoolCohorts, courseOutcomes, dropoutReasons, retention, placementsBySource, byDistrict, womenShare, batchTable, batchCount, batchSummary, geoCounts } from "@/lib/stats-detail";
import { districtLabel } from "@/lib/normalize";
import { Pagination, getPaging } from "@/components/ui/pagination";
import { PageHeader, Panel, PanelTitle, Stat, SigCard, TabLinks, fmt, pct, cx, ProgramDot, StatusPill, Table } from "@/components/ui/kit";
import { StatsView } from "@/components/charts/stats-view";

export default async function Stats({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const staff = await requireStaff();
  const dbPrograms = await getPrograms();
  const progMap = Object.fromEntries(dbPrograms.map((p) => [p.code, p]));
  const TABS = ["ALL", ...dbPrograms.map((p) => p.code)];
  const sp = await searchParams;
  const tab = sp.program ?? (staff.role === "manager" && staff.program ? staff.program : "ALL");
  const program = tab === "ALL" ? null : tab;
  const bstatus = sp.batches ?? "running";
  const { page, size, offset } = getPaging(sp);

  const [h, status, byYear, cohorts, courses, dropouts, ret, sources, districts, women, batches, bsum, bcount, geo] = await Promise.all([
    headline(),
    programStatus(),
    enrolmentsByYear(program),
    schoolCohorts(),
    courseOutcomes(program),
    dropoutReasons(program),
    retention(),
    placementsBySource(),
    byDistrict(program),
    womenShare(),
    program === "SCHOOL" || program === "HIRING" ? Promise.resolve([]) : batchTable(program, bstatus === "all" ? null : bstatus, size, offset),
    batchSummary(program),
    program === "SCHOOL" || program === "HIRING" ? Promise.resolve(0) : batchCount(program, bstatus === "all" ? null : bstatus),
    geoCounts(),
  ]);

  const st = (code: string | null, s: string[]) => status.filter((x) => (!code || x.program === code) && s.includes(x.status)).reduce((a, b) => a + b.n, 0);
  const total = (code: string | null) => status.filter((x) => !code || x.program === code).reduce((a, b) => a + b.n, 0);
  const w = women.find((x) => x.program === program);
  const running = bsum.find((b) => b.status === "running");
  const upcoming = bsum.find((b) => b.status === "upcoming");

  const tiles: { label: string; value: string; sub?: string }[] =
    program === "SCHOOL"
      ? [
          { label: "Students, all years", value: fmt(total("SCHOOL")) },
          { label: "Studying now", value: fmt(st("SCHOOL", ["active"])) },
          { label: "Passed Class 10", value: fmt(st("SCHOOL", ["completed"])) },
          { label: "Left before Class 10", value: pct(st("SCHOOL", ["dropped"]) / total("SCHOOL")), sub: `${fmt(st("SCHOOL", ["dropped"]))} students` },
        ]
      : program === "HIRING"
        ? [
            { label: "Job seekers registered", value: fmt(total("HIRING")) },
            { label: "Placed", value: fmt(st("HIRING", ["placed", "left_job"])), sub: pct(st("HIRING", ["placed", "left_job"]) / total("HIRING")) + " of registered" },
            { label: "Still in the job at 3 months", value: pct(ret[0].retained / Math.max(1, ret[0].reached)) },
            { label: "Waiting for a job", value: fmt(st("HIRING", ["active"])) },
          ]
        : program
          ? [
              { label: "Enrolments, all years", value: fmt(total(program)), sub: w ? `${pct(w.women / w.total)} women` : undefined },
              { label: "Completion rate", value: pct(st(program, ["completed", "placed"]) / Math.max(1, st(program, ["completed", "placed", "dropped"]))), sub: "of finished enrolments" },
              { label: "In running batches", value: fmt(running?.enrolled ?? 0), sub: running ? `${running.batches} batches · ${pct((running.enrolled ?? 0) / Math.max(1, running.capacity))} full` : undefined },
              { label: "Seats in upcoming batches", value: fmt(upcoming?.capacity ?? 0), sub: upcoming ? `${fmt(upcoming.enrolled)} taken · ${upcoming.batches} batches` : undefined },
            ]
          : [
              { label: "Unique people", value: fmt(h.people), sub: `${fmt(h.enrolments)} enrolments` },
              { label: "In 2 or more programs", value: fmt(h.multi), sub: pct(h.multi / h.people) + " of everyone" },
              { label: "Placed in jobs", value: fmt(st(null, ["placed", "left_job"])), sub: "Impact Hiring + Women in Tech" },
              { label: "Women", value: pct(women.reduce((a, b) => a + b.women, 0) / Math.max(1, women.reduce((a, b) => a + b.total, 0))), sub: "share of program participants" },
            ];

  return (
    <>
      <PageHeader
        eyebrow="Stats"
        title={program ? (progMap[program]?.name ?? program) : "All programs"}
        lede="Every figure counts people once, using the N1 ID. Each chart has a table view. Ask Nirmaan answers follow-up questions in plain English."
      />
      <TabLinks
        value={tab}
        tabs={TABS.map((t) => ({
          id: t,
          href: `/stats?program=${t}`,
          label: (
            <>
              {t !== "ALL" && <ProgramDot code={t} color={progMap[t]?.color} />}
              {t === "ALL" ? "All programs" : (progMap[t]?.shortName ?? programName(t))}
            </>
          ),
        }))}
      />

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t, i) => (
          <SigCard key={t.label} tone={(["peach", "mint", "yellow", "cream"] as const)[i % 4]} className="p-6">
            <Stat label={t.label} value={t.value} sub={t.sub} />
          </SigCard>
        ))}
      </div>


      <StatsView d={{ program, programs: dbPrograms.map((p) => ({ code: p.code, shortName: p.shortName, color: p.color })), byYear, cohorts, courses, dropouts, retention: ret, sources, districts, status, geo }} />

      {(program === null || program === "SKILLS" || program === "WIT") && (
        <Panel className="mt-6" pad={false}>
          <div className="flex flex-wrap items-start justify-between gap-3 p-5 pb-3">
            <PanelTitle note="Seats, fill and outcomes per batch. Open a batch for its roster.">Batches</PanelTitle>
            <div className="flex gap-1 text-[12px]">
              {["running", "upcoming", "completed", "all"].map((s) => (
                <Link key={s} href={`/stats?program=${tab}&batches=${s}`} className={cx("rounded-[6px] border px-2 py-0.5", bstatus === s ? "border-brand bg-brand text-white" : "border-rule text-ink-2 hover:bg-paper-2")}>
                  {s}
                </Link>
              ))}
            </div>
          </div>
          <Table>
            <thead>
              <tr>
                <th>Batch</th>
                <th>Course</th>
                <th>Centre</th>
                <th>Dates</th>
                <th className="w-[220px]">Seats filled</th>
                <th className="text-right">Completed</th>
                <th className="text-right">Dropped</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {batches.map((b) => {
                const fill = b.enrolled / Math.max(1, b.capacity);
                return (
                  <tr key={b.id}>
                    <td>
                      <Link href={`/stats/batches/${b.id}`} className="flex items-center gap-1.5 font-mono text-[12px] hover:underline">
                        <ProgramDot code={b.program} /> {b.id}
                      </Link>
                    </td>
                    <td className="text-[12.5px]">{b.course}</td>
                    <td className="text-[12px] text-ink-2">
                      {b.site}
                      <span className="block text-[11px] text-muted">{districtLabel(b.district)}</span>
                    </td>
                    <td className="font-mono text-[11.5px] whitespace-nowrap text-ink-2">
                      {b.start_date} → {b.end_date}
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 rounded-full bg-paper-2">
                          <div className={cx("h-1.5 rounded-full", fill > 1 ? "bg-warn" : "bg-brand")} style={{ width: `${Math.min(100, fill * 100)}%` }} />
                        </div>
                        <span className="w-[64px] text-right font-mono text-[11px] text-ink-2">
                          {b.enrolled}/{b.capacity}
                        </span>
                      </div>
                    </td>
                    <td className="text-right font-mono text-[12px]">{b.completed || "—"}</td>
                    <td className="text-right font-mono text-[12px]">{b.dropped || "—"}</td>
                    <td>
                      <StatusPill status={b.status === "running" ? "active" : b.status === "upcoming" ? "applied" : "completed"} label={b.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
          <Pagination path="/stats" params={{ program: tab, batches: bstatus }} page={page} size={size} total={bcount} />
        </Panel>
      )}
    </>
  );
}
