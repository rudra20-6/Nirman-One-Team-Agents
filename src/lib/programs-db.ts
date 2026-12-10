import { asc } from "drizzle-orm";
import { getDb, schema } from "@/db/client";
import { PROGRAMS } from "./programs";
import type { EligibilityRules } from "./eligibility";

export interface DbProgram {
  code: string;
  name: string;
  shortName: string;
  description: string;
  portalName: string;
  portalIdExample: string;
  stage: number;
  color: string;
  eligibility: EligibilityRules;
  active: boolean;
}

export async function getPrograms(includeHelpline = false): Promise<DbProgram[]> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.programs)
    .orderBy(asc(schema.programs.stage), asc(schema.programs.name));
  const list: DbProgram[] = (rows.length > 0 ? rows : PROGRAMS.map((p) => ({ ...p, active: true }))).map((p) => ({
    code: p.code,
    name: p.name,
    shortName: p.shortName,
    description: p.description,
    portalName: p.portalName,
    portalIdExample: p.portalIdExample,
    stage: p.stage,
    color: p.color,
    eligibility: (p.eligibility ?? {}) as EligibilityRules,
    active: p.active ?? true,
  }));
  return list.filter((p) => p.active && (includeHelpline || p.code !== "HELPLINE"));
}

export async function getProgramMap(includeHelpline = true): Promise<Record<string, DbProgram>> {
  const list = await getPrograms(includeHelpline);
  return Object.fromEntries(list.map((p) => [p.code, p]));
}
