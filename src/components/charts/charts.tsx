"use client";

/**
 * Chart building blocks for Stats. Conventions (see the dataviz rules in the README):
 * thin marks with 4px rounded data ends, one y-axis, legend for 2+ series plus direct end labels,
 * text in ink colours (never the series colour), a hover tooltip on every mark, and a table view on every chart.
 */
import { useState, type ReactNode } from "react";
import { ResponsiveContainer, LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, LabelList, Cell, PieChart, Pie } from "recharts";
import { Table as TableIcon, ChartBar } from "@phosphor-icons/react";
import { cx } from "@/components/ui/kit";

const nf = (n: number) => n.toLocaleString("en-IN");

export function ChartCard({ title, note, children, table, right }: { title: string; note?: ReactNode; children: ReactNode; table: { head: string[]; rows: (string | number)[][] }; right?: ReactNode }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section className="rounded-[10px] border border-rule bg-panel p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[13px] font-semibold text-ink">{title}</h2>
          {note && <p className="mt-0.5 text-[12px] text-muted">{note}</p>}
        </div>
        <div className="flex items-center gap-2">
          {right}
          <button
            onClick={() => setAsTable((v) => !v)}
            className="flex items-center gap-1 rounded-[6px] border border-rule px-1.5 py-0.5 text-[11px] text-ink-2 hover:bg-paper-2"
            aria-label={asTable ? "Show chart" : "Show table"}
          >
            {asTable ? <ChartBar size={12} /> : <TableIcon size={12} />} {asTable ? "Chart" : "Table"}
          </button>
        </div>
      </div>
      {asTable ? (
        <div className="thin-scroll max-h-[320px] overflow-auto">
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="eyebrow text-left">
                {table.head.map((h, i) => (
                  <th key={h} className={cx("border-b border-rule-strong py-1.5 font-normal", i > 0 && "text-right")}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((r, i) => (
                <tr key={i} className="border-b border-rule">
                  {r.map((c, j) => (
                    <td key={j} className={cx("py-1.5", j > 0 && "text-right font-mono tabular")}>
                      {typeof c === "number" ? nf(c) : c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </section>
  );
}

function TipBox({ title, lines }: { title: string; lines: { color?: string; label: string; value: string }[] }) {
  return (
    <div className="rounded-[7px] border border-rule-strong bg-panel px-2.5 py-1.5 text-[12px] shadow-lift">
      <div className="mb-0.5 font-medium text-ink">{title}</div>
      {lines.map((l) => (
        <div key={l.label} className="flex items-center gap-2 text-ink-2">
          {l.color && <span className="h-2 w-2 rounded-[2px]" style={{ background: l.color }} />}
          <span className="flex-1">{l.label}</span>
          <span className="font-mono tabular">{l.value}</span>
        </div>
      ))}
    </div>
  );
}

export interface Series {
  key: string;
  label: string;
  color: string;
}

/** Lines over time, one per series, with a legend and a direct label at each line's end. */
export function Lines({ data, x, series, height = 260, format = nf }: { data: Record<string, number | string>[]; x: string; series: Series[]; height?: number; format?: (n: number) => string }) {
  const last = data[data.length - 1];
  return (
    <div>
      {series.length > 1 && <Legend series={series} />}
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ top: 8, right: 96, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--color-rule)" />
          <XAxis dataKey={x} tickLine={false} axisLine={{ stroke: "var(--color-rule-strong)" }} />
          <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={(v) => format(Number(v))} />
          <Tooltip
            cursor={{ stroke: "var(--color-rule-strong)" }}
            content={({ active, payload, label }) =>
              active && payload?.length ? <TipBox title={String(label)} lines={series.map((s) => ({ color: s.color, label: s.label, value: format(Number(payload.find((p) => p.dataKey === s.key)?.value ?? 0)) }))} /> : null
            }
          />
          {series.map((s) => (
            <Line key={s.key} dataKey={s.key} stroke={s.color} strokeWidth={2} dot={{ r: 3, strokeWidth: 0, fill: s.color }} activeDot={{ r: 5, stroke: "#fffdf8", strokeWidth: 2 }} isAnimationActive={false}>
              <LabelList
                dataKey={s.key}
                content={(p) => {
                  const { x: lx, y: ly, index } = p as { x: number; y: number; index: number };
                  if (index !== data.length - 1) return null;
                  return (
                    <text x={lx + 8} y={ly} dy={4} className="fill-ink-2 text-[11px]">
                      {s.label} {format(Number(last[s.key] ?? 0))}
                    </text>
                  );
                }}
              />
            </Line>
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Horizontal bars for one measure (ranked), value printed at the bar end. */
export function HBars({ data, label, value, color = "var(--color-brand)", format = nf, height, colorOf }: { data: Record<string, number | string>[]; label: string; value: string; color?: string; format?: (n: number) => string; height?: number; colorOf?: (row: Record<string, number | string>) => string }) {
  const h = height ?? Math.max(120, data.length * 30 + 10);
  return (
    <ResponsiveContainer width="100%" height={h}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 56, bottom: 0, left: 0 }} barCategoryGap={8}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey={label} width={170} tickLine={false} axisLine={false} interval={0} />
        <Tooltip cursor={{ fill: "var(--color-paper-2)" }} content={({ active, payload }) => (active && payload?.length ? <TipBox title={String(payload[0].payload[label])} lines={[{ label: "Value", value: format(Number(payload[0].value)) }]} /> : null)} />
        <Bar dataKey={value} fill={color} radius={[0, 4, 4, 0]} maxBarSize={16} isAnimationActive={false}>
          {colorOf && data.map((d, i) => <Cell key={i} fill={colorOf(d)} />)}
          <LabelList dataKey={value} position="right" formatter={(v: unknown) => format(Number(v))} className="fill-ink-2 font-mono text-[11px]" />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Vertical bars for one measure over a category axis (e.g. years). */
export function VBars({ data, x, value, color = "var(--color-brand)", format = nf, height = 240 }: { data: Record<string, number | string>[]; x: string; value: string; color?: string; format?: (n: number) => string; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 20, right: 8, bottom: 0, left: 0 }} barCategoryGap="28%">
        <CartesianGrid vertical={false} stroke="var(--color-rule)" />
        <XAxis dataKey={x} tickLine={false} axisLine={{ stroke: "var(--color-rule-strong)" }} />
        <YAxis tickLine={false} axisLine={false} width={44} tickFormatter={(v) => format(Number(v))} />
        <Tooltip cursor={{ fill: "var(--color-paper-2)" }} content={({ active, payload, label }) => (active && payload?.length ? <TipBox title={String(label)} lines={[{ label: "Value", value: format(Number(payload[0].value)) }]} /> : null)} />
        <Bar dataKey={value} fill={color} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false}>
          <LabelList dataKey={value} position="top" formatter={(v: unknown) => format(Number(v))} className="fill-ink-2 font-mono text-[11px]" />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** 100% stacked horizontal bars (outcome mix per course). Segments are separated by a 2px surface gap. */
export function StackedShare({ rows, parts }: { rows: { label: string; sub?: string; values: Record<string, number> }[]; parts: Series[] }) {
  const [hover, setHover] = useState<string | null>(null);
  return (
    <div>
      <Legend series={parts} />
      <div className="space-y-2.5">
        {rows.map((r) => {
          const total = parts.reduce((a, p) => a + (r.values[p.key] ?? 0), 0) || 1;
          const visible = parts.filter((p) => (r.values[p.key] ?? 0) > 0);
          return (
            <div key={r.label} className="grid grid-cols-[minmax(0,190px)_1fr_52px] items-center gap-3">
              <div className="min-w-0">
                <div className="truncate text-[12.5px] text-ink">{r.label}</div>
                {r.sub && <div className="truncate text-[10.5px] text-muted">{r.sub}</div>}
              </div>
              <div className="flex h-[16px] gap-[2px]">
                {visible.map((p, i) => {
                  const v = r.values[p.key] ?? 0;
                  const id = `${r.label}|${p.key}`;
                  return (
                    <div
                      key={p.key}
                      onMouseEnter={() => setHover(id)}
                      onMouseLeave={() => setHover(null)}
                      className="relative"
                      style={{
                        width: `${(v / total) * 100}%`,
                        background: p.color,
                        opacity: hover && hover !== id ? 0.55 : 1,
                        borderRadius: `${i === 0 ? 4 : 0}px ${i === visible.length - 1 ? 4 : 0}px ${i === visible.length - 1 ? 4 : 0}px ${i === 0 ? 4 : 0}px`,
                      }}
                    >
                      {hover === id && (
                        <div className="pointer-events-none absolute bottom-[22px] left-0 z-10 whitespace-nowrap">
                          <TipBox title={r.label} lines={[{ color: p.color, label: p.label, value: `${nf(v)} · ${Math.round((v / total) * 100)}%` }]} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="text-right font-mono text-[11px] text-ink-2">{nf(total)}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Legend({ series }: { series: Series[] }) {
  return (
    <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1">
      {series.map((s) => (
        <span key={s.key} className="flex items-center gap-1.5 text-[12px] text-ink-2">
          <span className="h-2.5 w-2.5 rounded-[2px]" style={{ background: s.color }} />
          {s.label}
        </span>
      ))}
    </div>
  );
}

export interface Slice {
  label: string;
  value: number;
  color?: string;
}

const SLICE_COLORS = ["#2a6fd0", "#c8552b", "#178a6a", "#c4880f", "#9b45b0", "#5b616b"];

/** Donut: gaps between arcs, the total in the middle, a legend with value and share, hover lifts a slice. At most 6 slices; the rest fold into "Other". */
export function Donut({ data, unit, centerLabel = "Total", format = nf, height = 230 }: { data: Slice[]; unit?: string; centerLabel?: string; format?: (n: number) => string; height?: number }) {
  const [active, setActive] = useState<number | null>(null);
  const sorted = [...data].filter((d) => d.value > 0).sort((a, b) => b.value - a.value);
  const top = sorted.slice(0, 6);
  const rest = sorted.slice(6).reduce((a, b) => a + b.value, 0);
  const slices = (rest > 0 ? [...top, { label: "Other", value: rest, color: "#c9ccd2" }] : top).map((s, i) => ({ ...s, color: s.color ?? SLICE_COLORS[i % SLICE_COLORS.length] }));
  const total = slices.reduce((a, b) => a + b.value, 0) || 1;
  const shown = active !== null ? slices[active] : null;
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
      <div className="relative shrink-0" style={{ width: height, height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={slices}
              dataKey="value"
              nameKey="label"
              innerRadius="62%"
              outerRadius="94%"
              paddingAngle={2}
              cornerRadius={4}
              stroke="#fff"
              strokeWidth={2}
              startAngle={90}
              endAngle={-270}
              isAnimationActive={false}
              onMouseEnter={(_, i) => setActive(i)}
              onMouseLeave={() => setActive(null)}
            >
              {slices.map((s, i) => (
                <Cell key={s.label} fill={s.color} fillOpacity={active === null || active === i ? 1 : 0.3} style={{ transition: "fill-opacity 150ms" }} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <div className="text-[12px] text-muted">{shown ? shown.label : centerLabel}</div>
            <div className="font-display text-[1.75rem] leading-tight tabular">{format(shown ? shown.value : total)}</div>
            {shown && <div className="text-[12px] text-muted tabular">{Math.round((shown.value / total) * 100)}%</div>}
          </div>
        </div>
      </div>
      <ul className="min-w-[180px] flex-1 space-y-1.5">
        {slices.map((s, i) => (
          <li key={s.label} onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)} className={cx("flex items-center gap-2 rounded-md px-2 py-1 text-[13px]", active === i && "bg-paper-2")}>
            <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: s.color }} />
            <span className="flex-1 truncate text-ink">{s.label}</span>
            <span className="font-mono tabular text-ink-2">{format(s.value)}</span>
            <span className="w-9 text-right font-mono text-[12px] text-muted tabular">{Math.round((s.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
