import { z } from "zod";
import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { apiStaff } from "@/lib/session";
import { announce } from "@/lib/live";
import { RULE_BY_ID } from "@/lib/outreach";

const Body = z.object({
  status: z.enum(["open", "contacted", "enrolled", "not_interested", "unreachable", "dismissed"]),
  note: z.string().max(500).optional(),
});

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const staff = await apiStaff(["admin", "manager", "steward"]);
  if (staff instanceof Response) return staff;
  const { id } = await ctx.params;
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  const [o] = await rows<{ id: number; n1_id: string; rule_id: string; owner_program: string; full_name: string }>(sql`
    UPDATE outreach o SET status = ${parsed.data.status}, note = COALESCE(${parsed.data.note ?? null}, o.note), updated_at = now()
    FROM persons p WHERE o.id = ${Number(id)} AND p.n1_id = o.n1_id
    RETURNING o.id, o.n1_id, o.rule_id, o.owner_program, p.full_name`);
  if (!o) return Response.json({ error: "Not found" }, { status: 404 });
  await announce(staff.email, "outreach.update", {
    title: `${o.full_name}: marked “${parsed.data.status.replace("_", " ")}”`,
    detail: `${RULE_BY_ID[o.rule_id]?.title ?? o.rule_id}${parsed.data.note ? ` · ${parsed.data.note}` : ""}`,
    n1Id: o.n1_id,
    program: o.owner_program,
  });
  return Response.json({ ok: true });
}
