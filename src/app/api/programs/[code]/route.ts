import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db/client";
import { apiStaff } from "@/lib/session";
import { audit } from "@/lib/audit";
import { checkEligibility } from "@/lib/eligibility";
import { PROGRAM_BY_CODE, type ProgramCode } from "@/lib/programs";

const Rules = z
  .object({
    minAge: z.number().int().min(0).max(100).optional(),
    maxAge: z.number().int().min(0).max(100).optional(),
    genders: z.array(z.enum(["F", "M", "O"])).optional(),
    educationLevels: z.array(z.string()).optional(),
    minEducation: z.string().optional(),
    degrees: z.array(z.string()).optional(),
    passoutWithinYears: z.number().int().min(0).max(30).optional(),
    requirePhone: z.boolean().optional(),
    requireGuardianPhone: z.boolean().optional(),
    requireGuardianConsentUnder18: z.boolean().optional(),
    excludeIfActiveIn: z.array(z.string()).optional(),
    qualifyingPath: z.object({ completedPrograms: z.array(z.string()), orMinEducation: z.string().optional() }).optional(),
    notes: z.string().max(400).optional(),
  })
  .strict();

/** Admin edits a program's eligibility rules. Takes effect for new uploads, sign-ups and reach-out lists right away. */
export async function PUT(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const staff = await apiStaff(["admin"]);
  if (staff instanceof Response) return staff;
  const { code } = await ctx.params;
  const db = await getDb();
  const [found] = await db.select({ code: schema.programs.code }).from(schema.programs).where(eq(schema.programs.code, code));
  if (!found && !PROGRAM_BY_CODE[code as ProgramCode]) {
    return Response.json({ error: "Unknown program" }, { status: 404 });
  }
  const parsed = Rules.safeParse(await req.json());
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "Bad rules" }, { status: 400 });
  const r = parsed.data;
  if (r.minAge !== undefined && r.maxAge !== undefined && r.minAge > r.maxAge) return Response.json({ error: "Minimum age is above maximum age" }, { status: 400 });
  await db.execute(sql`UPDATE programs SET eligibility = ${JSON.stringify(r)}::jsonb WHERE code = ${code}`);
  await audit(staff.email, "program.rules", "program", code, { rules: r });
  return Response.json({ ok: true });
}

/** Try the rules on a made-up person without saving anything. */
export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const staff = await apiStaff();
  if (staff instanceof Response) return staff;
  await ctx.params;
  const b = (await req.json()) as { rules: z.infer<typeof Rules>; profile: Parameters<typeof checkEligibility>[0] };
  const parsed = Rules.safeParse(b.rules);
  if (!parsed.success) return Response.json({ error: "Bad rules" }, { status: 400 });
  return Response.json(checkEligibility({ ...b.profile, enrollments: b.profile.enrollments ?? [] }, parsed.data));
}
