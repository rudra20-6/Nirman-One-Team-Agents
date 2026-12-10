/** Turns a validated QueryPlan into SQL. Only catalog fragments and bound parameters ever reach the database. */
import { sql, type SQL } from "drizzle-orm";
import { CATALOG, type Dim } from "./catalog";
import { type QueryPlan } from "./plan";
import { normDistrict } from "../normalize";

export class PlanError extends Error {
  constructor(message: string) {
    super(message);
  }
}

export interface Compiled {
  query: SQL;
  /** the same query with values inlined, for the "How I got this" panel (never executed) */
  display: string;
  columns: { key: string; label: string; kind: "dim" | "metric"; unit?: string }[];
  metricLabel: string;
  note?: string;
  filtersText: string[];
}

const lit = (v: string | number) => (typeof v === "number" ? String(v) : `'${v.replace(/'/g, "''")}'`);

function normValue(d: Dim, field: string, raw: string): string | number {
  const v = raw.trim();
  if (d.match === "number") {
    const n = Number(v);
    if (!Number.isFinite(n)) throw new PlanError(`“${v}” is not a number for ${field}`);
    return n;
  }
  if (field === "district") return normDistrict(v) ?? v.toLowerCase();
  if (field === "program") {
    const code = v.toUpperCase();
    if (!/^[A-Z0-9_]{2,24}$/.test(code)) {
      throw new PlanError(`“${v}” is not a valid program code`);
    }
    return code;
  }
  if (d.values) {
    const hit = d.values.find((x) => x.toLowerCase() === v.toLowerCase() || x.toLowerCase().replace(/_/g, " ") === v.toLowerCase());
    if (!hit) throw new PlanError(`“${v}” is not a valid ${field}. Options: ${d.values.join(", ")}`);
    return hit;
  }
  return v;
}

export function compile(plan: QueryPlan): Compiled {
  const cat = CATALOG[plan.source];
  const metric = cat.metrics[plan.metric];
  if (!metric) throw new PlanError(`“${plan.metric}” is not something I can measure for ${plan.source}. Options: ${Object.keys(cat.metrics).join(", ")}`);
  for (const g of plan.groupBy) if (!cat.dims[g]) throw new PlanError(`I can't group ${plan.source} by “${g}”. Options: ${Object.keys(cat.dims).join(", ")}`);

  const where: SQL[] = [];
  const whereD: string[] = [];
  const filtersText: string[] = [];
  const base = plan.source === "enrolments" || plan.source === "people" ? [`p.status = 'active'`] : [`p.status = 'active'`];
  base.forEach((b) => {
    where.push(sql.raw(b));
    whereD.push(b);
  });

  for (const f of plan.filters) {
    const d = cat.dims[f.field];
    if (!d) throw new PlanError(`I can't filter ${plan.source} by “${f.field}”. Options: ${Object.keys(cat.dims).join(", ")}`);
    const col = sql.raw(d.expr);
    if (f.op === "in") {
      const vals = f.value.split(/[,|]/).map((x) => normValue(d, f.field, x));
      where.push(sql`${col} IN (${sql.join(vals.map((v) => sql`${v}`), sql`, `)})`);
      whereD.push(`${d.expr} IN (${vals.map(lit).join(", ")})`);
      filtersText.push(`${d.label} is ${vals.join(" or ")}`);
      continue;
    }
    const v = normValue(d, f.field, f.value);
    if (d.match === "like" && f.op === "eq") {
      where.push(sql`${col} ILIKE ${"%" + v + "%"}`);
      whereD.push(`${d.expr} ILIKE ${lit("%" + v + "%")}`);
    } else {
      const op = { eq: "=", neq: "<>", gte: ">=", lte: "<=" }[f.op];
      if ((f.op === "gte" || f.op === "lte") && d.match !== "number") throw new PlanError(`“${f.field}” can't be compared with ${f.op}`);
      where.push(sql`${col} ${sql.raw(op)} ${v}`);
      whereD.push(`${d.expr} ${op} ${lit(v)}`);
    }
    filtersText.push(`${d.label} ${f.op === "neq" ? "is not" : f.op === "gte" ? "from" : f.op === "lte" ? "up to" : "is"} ${v}`);
  }

  const groups = plan.groupBy.map((g) => cat.dims[g]);
  const selectDims = groups.map((d, i) => sql`${sql.raw(d.expr)} AS ${sql.raw(`g${i}`)}`);
  const selectDimsD = groups.map((d, i) => `${d.expr} AS g${i}`);
  const orderAsc = groups.length > 0 && groups.every((d) => d.order === "asc");
  const order = groups.length === 0 ? sql`` : orderAsc ? sql`ORDER BY ${sql.raw(groups.map((_, i) => `g${i}`).join(", "))}` : sql`ORDER BY value DESC NULLS LAST`;
  const orderD = groups.length === 0 ? "" : orderAsc ? `ORDER BY ${groups.map((_, i) => `g${i}`).join(", ")}` : "ORDER BY value DESC NULLS LAST";
  const groupBy = groups.length ? sql`GROUP BY ${sql.raw(groups.map((_, i) => `g${i}`).join(", "))}` : sql``;
  const groupByD = groups.length ? `GROUP BY ${groups.map((_, i) => `g${i}`).join(", ")}` : "";
  // support count for small-cell suppression: distinct people behind each cell
  const supportExpr = plan.source === "outreach" ? "count(DISTINCT o.n1_id)" : "count(DISTINCT p.n1_id)";

  const query = sql`SELECT ${sql.join([...selectDims, sql`${sql.raw(metric.expr)} AS value`, sql`${sql.raw(supportExpr)} AS support`], sql`, `)} ${sql.raw(cat.from)} WHERE ${sql.join(where, sql` AND `)} ${groupBy} ${order} LIMIT ${plan.limit}`;
  const display = `SELECT ${[...selectDimsD, `${metric.expr} AS value`, `${supportExpr} AS support`].join(", ")}\n${cat.from}\nWHERE ${whereD.join("\n  AND ")}\n${groupByD} ${orderD} LIMIT ${plan.limit}`.replace(/\s+\n/g, "\n");

  return {
    query,
    display,
    columns: [...plan.groupBy.map((g, i) => ({ key: `g${i}`, label: cat.dims[g].label, kind: "dim" as const })), { key: "value", label: metric.label, kind: "metric" as const, unit: metric.unit }],
    metricLabel: metric.label,
    note: metric.note,
    filtersText,
  };
}
