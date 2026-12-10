"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Plus, X, ArrowCounterClockwise, SlidersHorizontal } from "@phosphor-icons/react";
import { PROGRAMS, PROGRAM_BY_CODE, type ProgramCode } from "@/lib/programs";
import { CATALOG } from "@/lib/ask/catalog";
import { btnClass, cx } from "@/components/ui/kit";
import { ChartCard, Lines, HBars, VBars, StackedShare, Donut, type Series } from "./charts";
import { IndiaMap, type GeoRow } from "./india-map";

const pctf = (n: number) => `${Math.round(n)}%`;
const title = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

export interface StatsData {
  program: string | null;
  programs?: { code: string; shortName: string; color: string }[];
  byYear: { year: number; program: string; n: number }[];
  cohorts: { year: number; passed: number; course: number; hiring: number; placed: number }[];
  courses: { program: string; course: string; total: number; active: number; completed: number; dropped: number; certified: number; placed: number }[];
  dropouts: { reason: string; n: number }[];
  retention: { check: string; reached: number; retained: number }[];
  sources: { source: string; registered: number; placed: number; median_salary: number | null }[];
  districts: { district: string; people: number }[];
  status: { program: string; status: string; n: number }[];
  geo: GeoRow[];
}

const OUTCOME_PARTS: Series[] = [
  { key: "completed", label: "Completed", color: "#1d7a46" },
  { key: "active", label: "In progress", color: "#2a5f9e" },
  { key: "dropped", label: "Dropped out", color: "#b03a2e" },
];

interface Custom {
  id: string;
  kind?: "auto" | "pie";
  metric: string;
  groupBy: string;
  program: string;
  gender: string;
  fromYear: string;
}

interface Def {
  id: string;
  title: string;
  /** programs it is relevant to (empty = all) */
  programs: string[];
  wide?: boolean;
  node: ReactNode;
}

export function StatsView({ d }: { d: StatsData }) {
  const key = `n1.stats.${d.program ?? "ALL"}`;
  const allProgs = d.programs ?? PROGRAMS.filter((p) => p.code !== "HELPLINE");
  const progs = allProgs.filter((p) => !d.program || p.code === d.program);
  const years = [...new Set(d.byYear.map((r) => r.year))].filter((y) => y >= 2018).sort();
  const yearRows = years.map((y) => ({ year: String(y), ...Object.fromEntries(progs.map((p) => [p.code, d.byYear.find((r) => r.year === y && r.program === p.code)?.n ?? 0])) }));
  const series: Series[] = progs.map((p) => ({ key: p.code, label: p.shortName, color: p.color }));
  const cohortRows = d.cohorts.map((c) => ({ year: String(c.year), pct: (c.course / c.passed) * 100 }));
  const retRows = d.retention.map((r) => ({ check: r.check, pct: r.reached ? (r.retained / r.reached) * 100 : 0 }));

  const STATUS_FILL: Record<string, string> = { applied: "#c9ccd2", active: "#254fad", completed: "#1d7a46", placed: "#0a2e0e", left_job: "#a86a00", dropped: "#b42318" };
  const STATUS_NAME: Record<string, string> = { applied: "Applied", active: "Active", completed: "Completed", placed: "Placed", left_job: "Left job", dropped: "Dropped out" };
  const mixData = d.program
    ? d.status.filter((x) => x.program === d.program).map((x) => ({ label: STATUS_NAME[x.status] ?? x.status, value: x.n, color: STATUS_FILL[x.status] }))
    : progs.map((p) => ({ label: p.shortName, value: d.status.filter((x) => x.program === p.code).reduce((a, b) => a + b.n, 0), color: p.color }));

  const defs: Def[] = useMemo(
    () => [
      {
        id: "byYear",
        title: "Enrolments per year",
        programs: [],
        node: (
          <ChartCard title="Enrolments started per year" note="Full years to date; 2027 batches already booked are not counted." table={{ head: ["Year", ...progs.map((p) => p.shortName)], rows: yearRows.map((r) => [r.year, ...progs.map((p) => Number((r as Record<string, unknown>)[p.code]))]) }}>
            <Lines data={yearRows} x="year" series={series} height={210} />
          </ChartCard>
        ),
      },
      {
        id: "mix",
        title: d.program ? "Outcome mix" : "Share by program",
        programs: [],
        node: (
          <ChartCard title={d.program ? "Where enrolments stand" : "Enrolments by program"} note={d.program ? "Share of enrolments by current status." : "Share of all enrolments. Hover a slice."} table={{ head: [d.program ? "Status" : "Program", "Enrolments"], rows: mixData.map((x) => [x.label, x.value]) }}>
            <Donut data={mixData} centerLabel="Enrolments" />
          </ChartCard>
        ),
      },
      {
        id: "courses",
        title: "Outcome by course",
        programs: ["SKILLS", "WIT"],
        node: (
          <ChartCard title="Outcome by course" note="Completed, still running, or dropped out. Hover for numbers." table={{ head: ["Course", "Enrolled", "Completed", "In progress", "Dropped", "Certified"], rows: d.courses.map((c) => [c.course, c.total, c.completed, c.active, c.dropped, c.certified]) }}>
            <StackedShare parts={OUTCOME_PARTS} rows={d.courses.slice(0, 7).map((c) => ({ label: c.course, sub: `${PROGRAM_BY_CODE[c.program as ProgramCode]?.shortName} · ${Math.round((c.certified / c.total) * 100)}% certified`, values: { completed: c.completed, active: c.active, dropped: c.dropped } }))} />
          </ChartCard>
        ),
      },
      {
        id: "dropouts",
        title: "Why people dropped out",
        programs: ["SKILLS", "WIT"],
        node: (
          <ChartCard title="Why people dropped out" note="Reason the centre recorded." table={{ head: ["Reason", "People"], rows: d.dropouts.map((r) => [r.reason, r.n]) }}>
            <HBars data={d.dropouts.slice(0, 7)} label="reason" value="n" color="#8a8f98" />
          </ChartCard>
        ),
      },
      {
        id: "cohorts",
        title: "School → course pipeline",
        programs: ["SCHOOL", "SKILLS", "WIT"],
        node: (
          <ChartCard title="Class 10 pass-outs who later joined a course" note="By year of passing in an adopted school. Needs one ID across programs." table={{ head: ["Passed in", "Students", "Joined a course", "Joined Impact Hiring"], rows: d.cohorts.map((c) => [String(c.year), c.passed, c.course, c.hiring]) }}>
            <VBars data={cohortRows} x="year" value="pct" format={pctf} color={PROGRAM_BY_CODE.SKILLS.color} height={210} />
          </ChartCard>
        ),
      },
      {
        id: "retention",
        title: "Job retention",
        programs: ["HIRING"],
        node: (
          <ChartCard title="Still in the job after placement" note="Share still employed at each check." table={{ head: ["Check", "Reached", "Still employed", "%"], rows: d.retention.map((r) => [r.check, r.reached, r.retained, r.reached ? `${Math.round((r.retained / r.reached) * 100)}%` : "—"]) }}>
            <VBars data={retRows} x="check" value="pct" format={pctf} color={PROGRAM_BY_CODE.HIRING.color} height={210} />
          </ChartCard>
        ),
      },
      {
        id: "sources",
        title: "Placement by source",
        programs: ["HIRING"],
        node: (
          <ChartCard title="Placement rate by where the job seeker came from" table={{ head: ["Source", "Registered", "Placed", "Median salary (₹/month)"], rows: d.sources.map((s) => [s.source, s.registered, s.placed, s.median_salary ? Math.round(s.median_salary) : "—"]) }}>
            <HBars data={d.sources.map((s) => ({ source: s.source, pct: (s.placed / Math.max(1, s.registered)) * 100 }))} label="source" value="pct" format={pctf} color={PROGRAM_BY_CODE.HIRING.color} />
          </ChartCard>
        ),
      },
      {
        id: "districts",
        title: "Where people live",
        programs: [],
        node: (
          <ChartCard title="Where people live" note="Top districts, distinct people." table={{ head: ["District", "People"], rows: d.districts.map((r) => [title(r.district), r.people]) }}>
            <HBars data={d.districts.slice(0, 8).map((r) => ({ ...r, district: title(r.district) }))} label="district" value="people" />
          </ChartCard>
        ),
      },
      {
        id: "map",
        title: "Map of India",
        programs: [],
        wide: true,
        node: (
          <ChartCard title="Where programs reach" note="People by state. Choose one or more programs." table={{ head: ["State", "Program", "People"], rows: d.geo.map((g) => [g.state.toUpperCase(), allProgs.find((p) => p.code === g.program)?.shortName ?? PROGRAM_BY_CODE[g.program as ProgramCode]?.shortName ?? g.program, g.n]) }}>
            <IndiaMap data={d.geo} programs={allProgs} />
          </ChartCard>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [d],
  );

  const relevant = defs.filter((x) => !x.programs.length || !d.program || x.programs.includes(d.program));
  const pref = ["byYear", "mix", "map"];
  const defaults = [...pref.filter((id) => relevant.some((r) => r.id === id)), ...relevant.filter((r) => !pref.includes(r.id)).slice(0, 1).map((r) => r.id)];
  const [on, setOn] = useState<string[]>(defaults);
  const [customs, setCustoms] = useState<Custom[]>([]);
  const [builder, setBuilder] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(key) ?? "null") as { on: string[]; customs: Custom[] } | null;
      if (s) {
        setOn(s.on.filter((id) => relevant.some((r) => r.id === id)));
        setCustoms(s.customs ?? []);
      }
    } catch {
      /* ignore a bad saved value */
    }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    if (ready) localStorage.setItem(key, JSON.stringify({ on, customs }));
  }, [on, customs, ready, key]);

  const toggle = (id: string) => setOn((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));

  return (
    <section>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <span className="mr-1 flex items-center gap-1.5 text-[13px] font-medium text-muted">
          <SlidersHorizontal size={14} /> Charts
        </span>
        {relevant.map((x) => (
          <button key={x.id} onClick={() => toggle(x.id)} aria-pressed={on.includes(x.id)} className={cx("rounded-full border px-3 py-1 text-[13px] transition-colors", on.includes(x.id) ? "border-ink bg-ink text-white" : "border-rule-strong bg-white text-ink-2 hover:border-ink/40")}>
            {x.title}
          </button>
        ))}
        <button onClick={() => setBuilder((b) => !b)} className={cx("flex items-center gap-1 rounded-full border border-dashed px-3 py-1 text-[13px]", builder ? "border-ink text-ink" : "border-rule-strong text-ink-2 hover:border-ink/40")}>
          <Plus size={12} /> Build your own
        </button>
        <button
          onClick={() => {
            setOn(defaults);
            setCustoms([]);
          }}
          className="ml-auto flex items-center gap-1 text-[13px] text-muted hover:text-ink"
        >
          <ArrowCounterClockwise size={13} /> Reset
        </button>
      </div>

      {builder && (
        <Builder
          program={d.program}
          programs={allProgs}
          onAdd={(c) => {
            setCustoms((x) => [...x, c]);
            setBuilder(false);
          }}
        />
      )}

      {on.length + customs.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-rule-strong px-6 py-14 text-center text-[14px] text-muted">Pick a chart above, or build your own.</div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {relevant
            .filter((x) => on.includes(x.id))
            .map((x) => (
              <Removable key={x.id} wide={x.wide} onRemove={() => toggle(x.id)}>
                {x.node}
              </Removable>
            ))}
          {customs.map((c) => (
            <Removable key={c.id} onRemove={() => setCustoms((x) => x.filter((y) => y.id !== c.id))}>
              <CustomChart spec={c} />
            </Removable>
          ))}
        </div>
      )}
    </section>
  );
}

/** Wraps a chart with a small remove button in its corner. */
function Removable({ children, onRemove, wide }: { children: ReactNode; onRemove: () => void; wide?: boolean }) {
  return (
    <div className={cx("group relative", wide && "lg:col-span-2")}>
      <button onClick={onRemove} aria-label="Remove chart" title="Remove chart" className="absolute top-3.5 right-[84px] z-10 grid h-6 w-6 place-items-center rounded-full text-faint opacity-0 transition-opacity hover:bg-paper-2 hover:text-ink group-hover:opacity-100 focus:opacity-100">
        <X size={12} />
      </button>
      {children}
    </div>
  );
}

const METRICS = Object.entries(CATALOG.enrolments.metrics);
const DIMS = Object.entries(CATALOG.enrolments.dims);

const sel = "h-9 rounded-md border border-rule-strong bg-white px-2 text-[13px] outline-none focus:border-[#458fff]";

function Builder({ program, programs, onAdd }: { program: string | null; programs: { code: string; shortName: string; color: string }[]; onAdd: (c: Custom) => void }) {
  const [metric, setMetric] = useState("people");
  const [groupBy, setGroupBy] = useState("year_started");
  const [prog, setProg] = useState(program ?? "");
  const [gender, setGender] = useState("");
  const [fromYear, setFromYear] = useState("");
  const [kind, setKind] = useState<"auto" | "pie">("auto");
  return (
    <div className="mb-6 rounded-[12px] bg-sig-cream p-5">
      <div className="mb-3 text-[14px] font-medium">Build a chart from the registry</div>
      <div className="flex flex-wrap items-end gap-3 text-[12.5px]">
        <label>
          <span className="mb-1 block text-ink/70">Measure</span>
          <select className={sel} value={metric} onChange={(e) => setMetric(e.target.value)}>
            {METRICS.map(([k, m]) => (
              <option key={k} value={k}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="mb-1 block text-ink/70">Break down by</span>
          <select className={sel} value={groupBy} onChange={(e) => setGroupBy(e.target.value)}>
            <option value="">Nothing (one number)</option>
            {DIMS.map(([k, dm]) => (
              <option key={k} value={k}>
                {dm.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="mb-1 block text-ink/70">Program</span>
          <select className={sel} value={prog} onChange={(e) => setProg(e.target.value)}>
            <option value="">All programs</option>
            {programs.map((p) => (
              <option key={p.code} value={p.code}>
                {p.shortName}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="mb-1 block text-ink/70">Who</span>
          <select className={sel} value={gender} onChange={(e) => setGender(e.target.value)}>
            <option value="">Everyone</option>
            <option value="F">Women</option>
            <option value="M">Men</option>
          </select>
        </label>
        <label>
          <span className="mb-1 block text-ink/70">From year</span>
          <select className={sel} value={fromYear} onChange={(e) => setFromYear(e.target.value)}>
            <option value="">Any</option>
            {[2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026].map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="mb-1 block text-ink/70">Chart</span>
          <select className={sel} value={kind} onChange={(e) => setKind(e.target.value as "auto" | "pie")}>
            <option value="auto">Best fit</option>
            <option value="pie">Pie / donut (counts only)</option>
          </select>
        </label>
        <button className={btnClass("primary")} onClick={() => onAdd({ id: `c${Date.now()}`, kind, metric, groupBy, program: prog, gender, fromYear })}>
          Add chart
        </button>
      </div>
    </div>
  );
}

interface Result {
  label: string;
  unit: string;
  by: string | null;
  filters: string[];
  note?: string;
  hidden: number;
  rows: { label: string; value: number }[];
  error?: string;
}

function CustomChart({ spec }: { spec: Custom }) {
  const [r, setR] = useState<Result | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/stats/query", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ metric: spec.metric, groupBy: spec.groupBy || undefined, program: spec.program || undefined, gender: spec.gender || undefined, fromYear: spec.fromYear ? Number(spec.fromYear) : undefined }),
    })
      .then((x) => x.json())
      .then((j) => live && setR(j))
      .catch(() => live && setR({ label: "", unit: "", by: null, filters: [], hidden: 0, rows: [], error: "Could not load this chart. Reload the page to try again." }));
    return () => {
      live = false;
    };
  }, [spec]);

  if (!r) return <div className="h-[260px] animate-pulse rounded-[10px] border border-rule bg-panel" />;
  if (r.error) return <div className="rounded-[10px] border border-rule bg-white p-5 text-[13px] text-bad">{r.error}</div>;
  if (r.rows.length === 0)
    return (
      <div className="rounded-[10px] border border-rule bg-white p-5">
        <div className="text-[14px] font-medium">{r.label}{r.by ? ` by ${r.by.toLowerCase()}` : ""}</div>
        <p className="mt-2 text-[13px] text-muted">No data for this combination{r.note ? ` (${r.note})` : ""}. Try another program or measure.</p>
      </div>
    );
  const fmtV = (n: number) => (r.unit === "%" ? `${n}%` : r.unit === "₹" ? `₹${n.toLocaleString("en-IN")}` : n.toLocaleString("en-IN"));
  const heading = `${r.label}${r.by ? ` by ${r.by.toLowerCase()}` : ""}`;
  const isYear = spec.groupBy === "year_started";
  return (
    <ChartCard title={heading} note={[r.filters.join(" · "), r.note, r.hidden ? `${r.hidden} small groups hidden` : ""].filter(Boolean).join(" · ") || "Your chart"} table={{ head: [r.by ?? "Measure", r.label], rows: r.rows.map((x) => [x.label, fmtV(x.value)]) }}>
      {spec.kind === "pie" && spec.groupBy && !r.unit && r.rows.length > 1 ? (
        <Donut data={r.rows.map((x) => ({ label: x.label, value: x.value }))} centerLabel={r.label} format={fmtV} />
      ) : r.rows.length === 1 && !spec.groupBy ? (
        <div className="py-8 text-center text-[3rem] leading-none tracking-[-0.03em] tabular">{fmtV(r.rows[0].value)}</div>
      ) : isYear ? (
        <VBars data={r.rows} x="label" value="value" format={fmtV} height={210} />
      ) : (
        <HBars data={r.rows.slice(0, 8)} label="label" value="value" format={fmtV} />
      )}
    </ChartCard>
  );
}
