import { z } from "zod";
import { asc } from "drizzle-orm";
import { getDb, schema } from "@/db/client";
import { apiStaff } from "@/lib/session";
import { audit } from "@/lib/audit";
import { PROGRAMS } from "@/lib/programs";

const EligibilityRulesSchema = z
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
    notes: z.string().max(400).optional(),
  })
  .strict();

const CreateProgram = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_]{2,24}$/, "Code must be 2–24 uppercase letters, numbers, or underscores"),
  name: z.string().trim().min(2, "Program name is required").max(120),
  shortName: z.string().trim().min(2, "Short name is required").max(40).optional(),
  description: z.string().trim().max(400).optional().default(""),
  color: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a 6-digit hex code")
    .optional()
    .default("#2a6fd0"),
  eligibility: EligibilityRulesSchema.optional().default({}),
});

export async function GET() {
  const staff = await apiStaff();
  if (staff instanceof Response) return staff;
  const db = await getDb();
  const rows = await db.select().from(schema.programs).orderBy(asc(schema.programs.stage), asc(schema.programs.name));
  if (rows.length > 0) return Response.json({ programs: rows });
  return Response.json({ programs: PROGRAMS });
}

export async function POST(req: Request) {
  const staff = await apiStaff(["admin"]);
  if (staff instanceof Response) return staff;

  const parsed = CreateProgram.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues[0]?.message ?? "Invalid program data" }, { status: 400 });
  }

  const data = parsed.data;
  if (
    data.eligibility.minAge !== undefined &&
    data.eligibility.maxAge !== undefined &&
    data.eligibility.minAge > data.eligibility.maxAge
  ) {
    return Response.json({ error: "Minimum age cannot be above maximum age" }, { status: 400 });
  }

  const shortName = data.shortName || data.name.slice(0, 40);

  try {
    const db = await getDb();
    const existing = await db.select({ code: schema.programs.code }).from(schema.programs);
    if (existing.some((p) => p.code === data.code)) {
      return Response.json({ error: `Program code "${data.code}" already exists` }, { status: 409 });
    }

    const newProgram = {
      code: data.code,
      name: data.name,
      shortName,
      description: data.description,
      portalName: "Nirmaan One",
      portalIdExample: `${data.code}-26-000001`,
      stage: 0,
      color: data.color,
      eligibility: data.eligibility,
      active: true,
    };

    await db.insert(schema.programs).values(newProgram);

    await audit(staff.email, "program.create", "program", data.code, {
      name: data.name,
      shortName,
      eligibility: data.eligibility,
    });

    return Response.json({ ok: true, program: newProgram }, { status: 201 });
  } catch (error) {
    return Response.json(
      { error: (error as Error).message || "Failed to save program" },
      { status: 500 },
    );
  }
}
