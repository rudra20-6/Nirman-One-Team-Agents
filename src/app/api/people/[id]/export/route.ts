import { getPerson } from "@/lib/person";
import { apiStaff, canSeePII } from "@/lib/session";
import { audit } from "@/lib/audit";

/** Everything held about one person, as JSON (data-subject access request under the DPDP Act). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const staff = await apiStaff(["admin", "manager", "steward"]);
  if (staff instanceof Response) return staff;
  if (!canSeePII(staff)) return Response.json({ error: "Not allowed" }, { status: 403 });
  const { id } = await ctx.params;
  const b = await getPerson(id);
  if (!b) return Response.json({ error: "Not found" }, { status: 404 });
  await audit(staff.email, "person.export", "person", b.person.n1Id, {});
  return new Response(JSON.stringify(b, null, 2), {
    headers: { "content-type": "application/json", "content-disposition": `attachment; filename="${b.person.n1Id}.json"` },
  });
}
