import { search } from "@/lib/search";
import { apiStaff, canSeePII } from "@/lib/session";

export async function GET(req: Request) {
  const staff = await apiStaff();
  if (staff instanceof Response) return staff;
  if (!canSeePII(staff)) return Response.json({ hits: [], note: "Funder accounts see aggregates only." });
  const q = new URL(req.url).searchParams.get("q") ?? "";
  const hits = await search(q, 12);
  return Response.json({ hits });
}
