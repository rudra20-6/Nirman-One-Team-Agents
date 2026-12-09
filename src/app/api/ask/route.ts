import { z } from "zod";
import { apiStaff } from "@/lib/session";
import { ask } from "@/lib/ask";

export const maxDuration = 90;

const Body = z.object({ question: z.string().min(1).max(600) });

export async function POST(req: Request) {
  const staff = await apiStaff();
  if (staff instanceof Response) return staff;
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "Ask a question" }, { status: 400 });
  return Response.json(await ask(parsed.data.question, staff));
}
