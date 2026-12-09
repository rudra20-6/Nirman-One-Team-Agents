import { z } from "zod";
import { rows } from "@/db/client";
import { apiStaff } from "@/lib/session";
import { CATALOG } from "@/lib/ask/catalog";
import { compile, PlanError } from "@/lib/ask/compile";
import { QueryPlan } from "@/lib/ask/plan";

const Body = z.object({
  metric: z.string(),
  groupBy: z.string().optional(),
  program: z.string().optional(),
  gender: z.string().optional(),
  fromYear: z.number().int().min(2015).max(2030).optional(),
});

/** Custom charts on the Stats page. Same catalog and compiler as Ask: only listed measures and groupings are possible. */
export async function POST(req: Request) {
  const staff = await apiStaff();
  if (staff instanceof Response) return staff;
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  const b = parsed.data;
  const filters: { field: string; op: "eq" | "gte"; value: string }[] = [];
  if (b.program) filters.push({ field: "program", op: "eq", value: b.program });
  if (b.gender) filters.push({ field: "gender", op: "eq", value: b.gender });
  if (b.fromYear) filters.push({ field: "year_started", op: "gte", value: String(b.fromYear) });
  try {
    const plan = QueryPlan.parse({ intent: "aggregate", source: "enrolments", metric: b.metric, groupBy: b.groupBy ? [b.groupBy] : [], filters, limit: b.groupBy === "year_started" ? 30 : 12 });
    const c = compile(plan);
    const data = await rows<Record<string, unknown>>(c.query);
    const viewer = staff.role === "viewer";
    let hidden = 0;
    const out = data
      .map((r) => {
        const small = viewer && b.groupBy && Number(r.support) < 5;
        if (small) hidden++;
        return { label: b.groupBy ? String(r.g0 ?? "unknown") : c.metricLabel, value: small ? null : r.value === null ? null : Number(r.value) };
      })
      .filter((r) => r.value !== null);
    const cat = CATALOG.enrolments;
    return Response.json({ label: c.metricLabel, unit: cat.metrics[b.metric]?.unit ?? "", by: b.groupBy ? cat.dims[b.groupBy].label : null, filters: c.filtersText, note: c.note, hidden, rows: out, sql: c.display });
  } catch (e) {
    return Response.json({ error: e instanceof PlanError ? e.message : "Could not build that chart" }, { status: 400 });
  }
}
