import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { requireStaff } from "@/lib/session";
import { programName } from "@/lib/programs";
import { Shell } from "@/components/shell/shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();
  const own = staff.role === "manager" && staff.program ? sql`AND owner_program = ${staff.program}` : sql``;
  const [c] = await rows<{ outreach: number; review: number }>(sql`
    SELECT (SELECT count(*) FROM outreach WHERE status = 'open' ${own})::int AS outreach,
           (SELECT count(*) FROM match_reviews WHERE status = 'open')::int AS review`);
  return (
    <Shell
      staff={{ name: staff.name, email: staff.email, role: staff.role, program: staff.program, programName: staff.program ? programName(staff.program) : null }}
      counts={staff.role === "viewer" ? { outreach: 0, review: 0 } : c}
    >
      {children}
    </Shell>
  );
}
