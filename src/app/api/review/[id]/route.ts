import { z } from "zod";
import { apiStaff } from "@/lib/session";
import { decideReview } from "@/lib/review";

const Body = z.object({ decision: z.enum(["merge", "separate"]), note: z.string().max(300).optional() });

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const staff = await apiStaff(["admin", "steward", "manager"]);
  if (staff instanceof Response) return staff;
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return Response.json({ error: "Bad request" }, { status: 400 });
  try {
    const r = await decideReview(Number((await ctx.params).id), parsed.data.decision, staff, parsed.data.note);
    return Response.json({ ok: true, ...r });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 409 });
  }
}
