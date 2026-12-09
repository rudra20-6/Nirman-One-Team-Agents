"use client";

import { useMemo, useState } from "react";
import { sankey, sankeyLinkHorizontal, sankeyJustify, type SankeyNode, type SankeyLink } from "d3-sankey";
import { fmt } from "@/components/ui/kit";

export interface Flow {
  entry: string;
  course: string;
  outcome: string;
  n: number;
}

const COLOR: Record<string, string> = {
  "School Adoption": "#c8552b",
  "Joined after school": "#8a8477",
  "Skill centres": "#178a6a",
  "Women in Tech": "#c4880f",
  "No course yet": "#b3ad9f",
  "Placed in a job": "#2a6fd0",
  "Seeking a job": "#7fa6e3",
  "Left job": "#8a8477",
  "Not in Impact Hiring": "#c9c3b5",
};
const ORDER = ["School Adoption", "Joined after school", "Skill centres", "Women in Tech", "No course yet", "Placed in a job", "Seeking a job", "Left job", "Not in Impact Hiring"];

type N = { name: string };
type L = { source: number; target: number; value: number };

const W = 820;
const H = 360;

/** How people move through Nirmaan's programs, counted once per person (possible only with one ID per person). */
export function LifecycleSankey({ flows }: { flows: Flow[] }) {
  const [hover, setHover] = useState<{ x: number; y: number; text: string; sub: string } | null>(null);

  const graph = useMemo(() => {
    const names = ORDER.filter((n) => flows.some((f) => f.entry === n || f.course === n || f.outcome === n));
    const idx = new Map(names.map((n, i) => [n, i]));
    const agg = new Map<string, number>();
    for (const f of flows) {
      const a = `${f.entry}|${f.course}`;
      const b = `${f.course}|${f.outcome}`;
      agg.set(a, (agg.get(a) ?? 0) + f.n);
      agg.set(b, (agg.get(b) ?? 0) + f.n);
    }
    const links: L[] = [...agg].map(([k, v]) => {
      const [s, t] = k.split("|");
      return { source: idx.get(s)!, target: idx.get(t)!, value: v };
    });
    const gen = sankey<N, L>()
      .nodeWidth(10)
      .nodePadding(16)
      .nodeAlign(sankeyJustify)
      .nodeSort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name))
      .extent([
        [1, 8],
        [W - 1, H - 8],
      ]);
    return gen({ nodes: names.map((name) => ({ name })), links: links.map((l) => ({ ...l })) });
  }, [flows]);

  const total = flows.reduce((s, f) => s + f.n, 0);
  const path = sankeyLinkHorizontal<N, L>();

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Flow of people from school through courses to jobs">
        <g fill="none">
          {graph.links.map((l, i) => {
            const s = l.source as SankeyNode<N, L>;
            const t = l.target as SankeyNode<N, L>;
            return (
              <path
                key={i}
                d={path(l as SankeyLink<N, L>) ?? undefined}
                stroke={COLOR[s.name]}
                strokeOpacity={hover?.text === `${s.name} → ${t.name}` ? 0.55 : 0.22}
                strokeWidth={Math.max(1, l.width ?? 1)}
                onMouseMove={(e) => {
                  const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                  setHover({ x: e.clientX - r.left, y: e.clientY - r.top, text: `${s.name} → ${t.name}`, sub: `${fmt(l.value)} people · ${((l.value / (s.value ?? 1)) * 100).toFixed(0)}% of ${s.name}` });
                }}
                onMouseLeave={() => setHover(null)}
                style={{ transition: "stroke-opacity 120ms" }}
              />
            );
          })}
        </g>
        {graph.nodes.map((n) => {
          const left = (n.x0 ?? 0) < W / 2;
          const mid = ((n.y0 ?? 0) + (n.y1 ?? 0)) / 2;
          return (
            <g key={n.name}>
              <rect x={n.x0} y={n.y0} width={(n.x1 ?? 0) - (n.x0 ?? 0)} height={Math.max(2, (n.y1 ?? 0) - (n.y0 ?? 0))} rx={2} fill={COLOR[n.name]} />
              <text x={left ? (n.x1 ?? 0) + 8 : (n.x0 ?? 0) - 8} y={mid} dy="-0.15em" textAnchor={left ? "start" : "end"} stroke="#fffdf8" strokeWidth={3} strokeLinejoin="round" paintOrder="stroke" className="fill-ink text-[12px] font-medium">
                {n.name}
              </text>
              <text x={left ? (n.x1 ?? 0) + 8 : (n.x0 ?? 0) - 8} y={mid} dy="1.05em" textAnchor={left ? "start" : "end"} stroke="#fffdf8" strokeWidth={3} strokeLinejoin="round" paintOrder="stroke" className="fill-muted font-mono text-[10.5px]">
                {fmt(n.value)} · {(((n.value ?? 0) / total) * 100).toFixed(0)}%
              </text>
            </g>
          );
        })}
      </svg>
      {hover && (
        <div className="pointer-events-none absolute z-10 rounded-[7px] border border-rule-strong bg-panel px-2.5 py-1.5 text-[12px] shadow-lift" style={{ left: hover.x + 12, top: hover.y + 12 }}>
          <div className="font-medium">{hover.text}</div>
          <div className="text-muted">{hover.sub}</div>
        </div>
      )}
      <div className="mt-2 grid grid-cols-3 text-center">
        {["Where they came from", "First course", "Job outcome"].map((s) => (
          <div key={s} className="eyebrow">
            {s}
          </div>
        ))}
      </div>
    </div>
  );
}
