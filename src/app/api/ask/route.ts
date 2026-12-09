import { z } from "zod";
import { apiStaff } from "@/lib/session";
import { ask } from "@/lib/ask";

export const maxDuration = 90;

const Body = z.object({
  question: z.string().min(1).max(600),
  personId: z.string().max(20).optional(),
  lastPersonId: z.string().max(20).optional(),
  history: z.array(z.object({ q: z.string().max(600), plan: z.unknown().optional() })).max(6).optional(),
});

export async function POST(req: Request) {
  const staff = await apiStaff();
  if (staff instanceof Response) return staff;
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Ask a question" }, { status: 400 });
  const { question, ...opts } = parsed.data;
  return Response.json(await ask(question, staff, opts as Parameters<typeof ask>[2]));
}
