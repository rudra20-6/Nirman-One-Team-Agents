import { z } from "zod";
import { sendMessages } from "@/lib/messaging";
import { apiStaff } from "@/lib/session";

const Body = z.object({
  channel: z.enum(["email", "sms"]),
  subject: z.string().max(200).optional(),
  body: z.string().min(1).max(5000),
  n1Ids: z.array(z.string()).max(2000).optional(),
  outreachIds: z.array(z.number().int()).max(2000).optional(),
  dryRun: z.boolean().optional(),
});

export async function POST(req: Request) {
  const staff = await apiStaff(["admin", "manager", "steward"]);
  if (staff instanceof Response) return staff;
  const parsed = Body.safeParse(await req.json());
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Bad request" }, { status: 400 });
  if (!parsed.data.n1Ids?.length && !parsed.data.outreachIds?.length) return Response.json({ error: "Pick at least one person" }, { status: 400 });
  const res = await sendMessages({ ...parsed.data, sender: { name: staff.name, email: staff.email } });
  return Response.json(res);
}
