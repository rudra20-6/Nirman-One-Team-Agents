import { computeOutreach } from "@/lib/outreach";
import { apiStaff } from "@/lib/session";
import { audit } from "@/lib/audit";

export async function POST() {
  const staff = await apiStaff(["admin", "manager", "steward"]);
  if (staff instanceof Response) return staff;
  const t0 = Date.now();
  const r = await computeOutreach();
  await audit(staff.email, "outreach.recompute", "outreach", null, { items: r.items });
  return Response.json({ ...r, ms: Date.now() - t0 });
}
