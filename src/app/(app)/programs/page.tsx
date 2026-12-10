import { asc } from "drizzle-orm";
import { getDb, schema } from "@/db/client";
import { requireStaff } from "@/lib/session";
import { PROGRAMS } from "@/lib/programs";
import { programRules } from "@/lib/person";
import type { EligibilityRules } from "@/lib/eligibility";
import { ProgramsView } from "@/components/programs/programs-list";
import type { ProgramItem } from "@/components/programs/add-program-button";

export const dynamic = "force-dynamic";

export default async function Programs() {
  const staff = await requireStaff();
  const db = await getDb();
  const [dbPrograms, rules] = await Promise.all([
    db.select().from(schema.programs).orderBy(asc(schema.programs.stage), asc(schema.programs.name)),
    programRules(),
  ]);
  const progs: ProgramItem[] = (dbPrograms.length > 0 ? dbPrograms : PROGRAMS)
    .filter((p) => p.code !== "HELPLINE")
    .map((p) => ({
      code: p.code,
      name: p.name,
      shortName: p.shortName,
      description: p.description,
      portalName: p.portalName,
      portalIdExample: p.portalIdExample,
      stage: p.stage,
      color: p.color,
      eligibility: (p.eligibility ?? {}) as EligibilityRules,
    }));

  return (
    <ProgramsView
      initialPrograms={progs}
      initialRules={rules}
      canEdit={staff.role === "admin"}
    />
  );
}
