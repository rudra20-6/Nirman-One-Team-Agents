"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import india from "@svg-maps/india";
import { PROGRAMS, PROGRAM_BY_CODE, type ProgramCode } from "@/lib/programs";
import { cx } from "@/components/ui/kit";

export interface GeoRow {
  state: string;
  program: string;
  n: number;
}

const DEFAULT_PROGS = PROGRAMS.filter((p) => p.code !== "HELPLINE").map((p) => ({ code: p.code, shortName: p.shortName, color: p.color }));
const nf = (n: number) => n.toLocaleString("en-IN");

/** Where programs reach, by state. Pick one or several programs; the colour is the number of people (one hue, light to dark). */
export function IndiaMap({ data, programs = DEFAULT_PROGS }: { data: GeoRow[]; programs?: { code: string; shortName: string; color: string }[] }) {
  const progCodes = useMemo(() => programs.map((p) => p.code), [programs]);
  const progMap = useMemo(() => Object.fromEntries(programs.map((p) => [p.code, p])), [programs]);
  const [sel, setSel] = useState<string[]>(progCodes);
  const [hover, setHover] = useState<string | null>(null);
  const refs = useRef<Record<string, SVGPathElement | null>>({});
  const [centres, setCentres] = useState<Record<string, [number, number]>>({});

  const by = useMemo(() => {
    const m = new Map<string, Record<string, number>>();
    for (const r of data) {
      const o = m.get(r.state) ?? {};
      o[r.program] = (o[r.program] ?? 0) + r.n;
      m.set(r.state, o);
    }
    return m;
  }, [data]);
  const total = (st: string) => sel.reduce((a, p) => a + (by.get(st)?.[p] ?? 0), 0);
  const max = Math.max(1, ...india.locations.map((l) => total(l.id)));
  const base = sel.length === 1 ? (progMap[sel[0]]?.color ?? PROGRAM_BY_CODE[sel[0] as ProgramCode]?.color ?? "#181d26") : "#181d26";
  const ranked = india.locations.map((l) => ({ id: l.id, name: l.name, n: total(l.id) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  const grand = ranked.reduce((a, b) => a + b.n, 0);
  const active = hover ?? ranked[0]?.id ?? null;
  const activeLoc = india.locations.find((l) => l.id === active);

  useLayoutEffect(() => {
    const c: Record<string, [number, number]> = {};
    for (const l of india.locations) {
      const el = refs.current[l.id];
      if (el && by.has(l.id)) {
        const b = el.getBBox();
        c[l.id] = [b.x + b.width / 2, b.y + b.height / 2];
      }
    }
    setCentres(c);
  }, [by]);

  const toggle = (p: string) => setSel((s) => (s.includes(p) ? (s.length === 1 ? s : s.filter((x) => x !== p)) : [...s, p]));

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-medium text-muted">Show</span>
        {programs.map((p) => (
          <button key={p.code} onClick={() => toggle(p.code)} aria-pressed={sel.includes(p.code)} className={cx("flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] transition-colors", sel.includes(p.code) ? "border-ink bg-ink text-white" : "border-rule-strong bg-white text-ink-2 hover:border-ink/40")}>
            <span className="h-2 w-2 rounded-[2px]" style={{ background: p.color }} />
            {p.shortName}
          </button>
        ))}
        <button onClick={() => setSel(progCodes)} className="ml-1 text-[13px] text-muted hover:text-ink">
          All
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="relative">
          <svg viewBox={india.viewBox} role="img" aria-label="Map of India showing people reached by state" className="mx-auto max-h-[540px] w-full">
            {india.locations.map((l) => {
              const n = total(l.id);
              const t = n / max;
              const fill = n > 0 ? `color-mix(in srgb, ${base} ${Math.round(22 + Math.sqrt(t) * 78)}%, #fff)` : "#eef0f3";
              return (
                <path
                  key={l.id}
                  ref={(el) => {
                    refs.current[l.id] = el;
                  }}
                  d={l.path}
                  fill={fill}
                  stroke={hover === l.id ? "#181d26" : "#fff"}
                  strokeWidth={hover === l.id ? 1.6 : 0.8}
                  strokeLinejoin="round"
                  onMouseEnter={() => setHover(l.id)}
                  onMouseLeave={() => setHover(null)}
                  style={{ transition: "fill 200ms, stroke 120ms", cursor: n > 0 ? "pointer" : "default" }}
                >
                  <title>{`${l.name}: ${n ? nf(n) + " people" : "no records"}`}</title>
                </path>
              );
            })}
            {Object.entries(centres)
              .filter(([id]) => total(id) > 0)
              .map(([id, [x, y]]) => (
                <text key={id} x={x} y={y} textAnchor="middle" dy="0.35em" className="pointer-events-none" style={{ fontSize: 10, fontWeight: 500, fill: total(id) / max > 0.45 ? "#fff" : "#181d26", paintOrder: "stroke", stroke: total(id) / max > 0.45 ? "none" : "#ffffffaa", strokeWidth: 2 }}>
                  {india.locations.find((l) => l.id === id)?.name.replace("Andhra Pradesh", "Andhra Pr.").replace("Tamil Nadu", "Tamil Nadu")}
                </text>
              ))}
          </svg>
          <div className="absolute bottom-2 left-2 flex items-center gap-2 text-[11.5px] text-muted">
            <span>fewer people</span>
            <span className="h-2 w-24 rounded-full" style={{ background: `linear-gradient(90deg, color-mix(in srgb, ${base} 22%, #fff), ${base})` }} />
            <span>more</span>
          </div>
        </div>

        <aside className="space-y-4">
          <div className="rounded-[12px] bg-sig-cream p-4">
            <div className="text-[12.5px] text-ink/65">{activeLoc?.name ?? "—"}</div>
            <div className="mt-1 font-display text-[2.25rem] leading-none tabular">{nf(total(active ?? ""))}</div>
            <div className="text-[12.5px] text-ink/65">people in {sel.length === progCodes.length ? "any program" : sel.map((p) => progMap[p]?.shortName ?? p).join(" + ")}</div>
            <ul className="mt-3 space-y-1">
              {programs.filter((p) => (by.get(active ?? "")?.[p.code] ?? 0) > 0).map((p) => (
                <li key={p.code} className={cx("flex items-center gap-2 text-[13px]", !sel.includes(p.code) && "opacity-40")}>
                  <span className="h-2 w-2 rounded-[2px]" style={{ background: p.color }} />
                  <span className="flex-1">{p.shortName}</span>
                  <span className="font-mono tabular">{nf(by.get(active ?? "")?.[p.code] ?? 0)}</span>
                </li>
              ))}
            </ul>
          </div>
          <ul className="space-y-1.5">
            {ranked.map((r) => (
              <li key={r.id} onMouseEnter={() => setHover(r.id)} onMouseLeave={() => setHover(null)} className={cx("rounded-md px-2 py-1", hover === r.id && "bg-paper-2")}>
                <div className="flex items-baseline justify-between text-[13px]">
                  <span>{r.name}</span>
                  <span className="font-mono tabular text-ink-2">
                    {nf(r.n)} <span className="text-muted">· {Math.round((r.n / grand) * 100)}%</span>
                  </span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-paper-2">
                  <div className="h-1.5 rounded-full" style={{ width: `${(r.n / ranked[0].n) * 100}%`, background: base }} />
                </div>
              </li>
            ))}
          </ul>
          <p className="text-[12px] leading-snug text-muted">Other states have no Nirmaan records yet. Add a district to <code className="font-mono">src/lib/geo.ts</code> when a program opens there.</p>
        </aside>
      </div>
    </div>
  );
}
