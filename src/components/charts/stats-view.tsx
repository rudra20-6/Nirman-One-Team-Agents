"use client";

import { PROGRAMS, PROGRAM_BY_CODE, type ProgramCode } from "@/lib/programs";
import { ChartCard, Lines, HBars, VBars, StackedShare, type Series } from "./charts";

const pctf = (n: number) => `${Math.round(n)}%`;
const title = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

export interface StatsData {
  program: string | null;
  byYear: { year: number; program: string; n: number }[];
  cohorts: { year: number; passed: number; course: number; hiring: number; placed: number }[];
  courses: { program: string; course: string; total: number; active: number; completed: number; dropped: number; certified: number; placed: number }[];
  dropouts: { reason: string; n: number }[];
  retention: { check: string; reached: number; retained: number }[];
  sources: { source: string; registered: number; placed: number; median_salary: number | null }[];
  districts: { district: string; people: number }[];
}

const OUTCOME_PARTS: Series[] = [
  { key: "completed", label: "Completed", color: "#1d7a46" },
  { key: "active", label: "In progress", color: "#2a5f9e" },
  { key: "dropped", label: "Dropped out", color: "#b03a2e" },
];

export function StatsView({ d }: { d: StatsData }) {
  const show = (codes: string[]) => !d.program || codes.includes(d.program);

  const progs = PROGRAMS.filter((p) => p.code !== "HELPLINE" && (!d.program || p.code === d.program));
  const years = [...new Set(d.byYear.map((r) => r.year))].filter((y) => y >= 2018).sort();
  const yearRows = years.map((y) => ({ year: String(y), ...Object.fromEntries(progs.map((p) => [p.code, d.byYear.find((r) => r.year === y && r.program === p.code)?.n ?? 0])) }));
  const series: Series[] = progs.map((p) => ({ key: p.code, label: p.shortName, color: p.color }));

  const cohortRows = d.cohorts.map((c) => ({ year: String(c.year), pct: (c.course / c.passed) * 100, hpct: (c.hiring / c.passed) * 100 }));
  const retRows = d.retention.map((r) => ({ check: r.check, pct: r.reached ? (r.retained / r.reached) * 100 : 0 }));

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <ChartCard
        title="Enrolments started per year"
        note="2026 is a full year to date; the 2027 batches already booked are not counted."
        table={{ head: ["Year", ...progs.map((p) => p.shortName)], rows: yearRows.map((r) => [r.year, ...progs.map((p) => Number((r as Record<string, unknown>)[p.code]))]) }}
      >
        <Lines data={yearRows} x="year" series={series} />
      </ChartCard>

      {show(["SCHOOL", "SKILLS", "WIT"]) && (
        <ChartCard
          title="Class 10 pass-outs who later joined a Nirmaan course"
          note="By year of passing Class 10 in an adopted school. Only possible with one ID across programs. Recent years are still young."
          table={{ head: ["Passed in", "Students", "Joined a course", "Joined Impact Hiring"], rows: d.cohorts.map((c) => [String(c.year), c.passed, c.course, c.hiring]) }}
        >
          <VBars data={cohortRows} x="year" value="pct" format={pctf} color={PROGRAM_BY_CODE.SKILLS.color} />
        </ChartCard>
      )}

      {show(["SKILLS", "WIT"]) && d.courses.length > 0 && (
        <ChartCard
          title="Outcome by course"
          note="Share of enrolments that completed, are still running, or dropped out. Hover a segment for numbers."
          table={{ head: ["Course", "Enrolled", "Completed", "In progress", "Dropped", "Certified"], rows: d.courses.map((c) => [c.course, c.total, c.completed, c.active, c.dropped, c.certified]) }}
        >
          <StackedShare
            parts={OUTCOME_PARTS}
            rows={d.courses.slice(0, 12).map((c) => ({
              label: c.course,
              sub: `${PROGRAM_BY_CODE[c.program as ProgramCode]?.shortName} · ${Math.round((c.certified / c.total) * 100)}% certified`,
              values: { completed: c.completed, active: c.active, dropped: c.dropped },
            }))}
          />
        </ChartCard>
      )}

      {show(["SKILLS", "WIT"]) && d.dropouts.length > 0 && (
        <ChartCard title="Why people dropped out" note="Reason recorded by the centre at drop-out." table={{ head: ["Reason", "People"], rows: d.dropouts.map((r) => [r.reason, r.n]) }}>
          <HBars data={d.dropouts.slice(0, 10)} label="reason" value="n" color="#8a8477" />
        </ChartCard>
      )}

      {show(["HIRING"]) && (
        <ChartCard
          title="Still in the job after placement"
          note="Share of placed people still employed at each check, among those placed long enough ago to reach it."
          table={{ head: ["Check", "Reached", "Still employed", "%"], rows: d.retention.map((r) => [r.check, r.reached, r.retained, r.reached ? `${Math.round((r.retained / r.reached) * 100)}%` : "—"]) }}
        >
          <VBars data={retRows} x="check" value="pct" format={pctf} color={PROGRAM_BY_CODE.HIRING.color} />
        </ChartCard>
      )}

      {show(["HIRING"]) && (
        <ChartCard
          title="Placement rate by where the job seeker came from"
          note="Placed (including those who later left) out of all registered."
          table={{ head: ["Source", "Registered", "Placed", "Median salary (₹/month)"], rows: d.sources.map((s) => [s.source, s.registered, s.placed, s.median_salary ? Math.round(s.median_salary) : "—"]) }}
        >
          <HBars data={d.sources.map((s) => ({ source: s.source, pct: (s.placed / Math.max(1, s.registered)) * 100 }))} label="source" value="pct" format={pctf} color={PROGRAM_BY_CODE.HIRING.color} />
        </ChartCard>
      )}

      <ChartCard title="Where people live" note="Top 12 districts, distinct people." table={{ head: ["District", "People"], rows: d.districts.map((r) => [title(r.district), r.people]) }}>
        <HBars data={d.districts.map((r) => ({ ...r, district: title(r.district) }))} label="district" value="people" color="var(--color-brand)" />
      </ChartCard>
    </div>
  );
}
