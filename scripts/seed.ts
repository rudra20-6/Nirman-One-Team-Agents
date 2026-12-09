/**
 * Builds the demo database from scratch:
 *   1. reference data (programs, schools, centres, employers, batches)
 *   2. staff accounts (Better Auth)
 *   3. migrates the four legacy portal exports through the real adapters + matcher (the helpline is held back
 *      for the live "onboard a new portal" demo)
 *   4. computes the Reach out lists
 *
 *   npm run datagen && npm run seed
 */
import fs from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";

loadEnv();

function loadEnv() {
  const p = path.join(process.cwd(), ".env");
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
}

async function main() {
  const t0 = Date.now();
  if (!process.env.DATABASE_URL) {
    const dir = process.env.PGLITE_DIR || path.join(process.cwd(), "data", "pglite");
    fs.rmSync(dir, { recursive: true, force: true });
    console.log("· fresh embedded database at", path.relative(process.cwd(), dir));
  }
  const { getDb, schema, closeDb } = await import("../src/db/client");
  const { PROGRAMS } = await import("../src/lib/programs");
  const { ADAPTERS } = await import("../src/lib/import/adapters");
  const { parseFile } = await import("../src/lib/import/parse");
  const { ingest, emptyContext } = await import("../src/lib/import/ingest");
  const { computeOutreach } = await import("../src/lib/outreach");
  const { getAuth } = await import("../src/lib/auth");
  const { audit } = await import("../src/lib/audit");

  const db = await getDb();
  if (process.env.DATABASE_URL) {
    await db.execute(sql`TRUNCATE persons, source_records, enrollments, events, match_reviews, outreach, messages, import_runs, audit_log, ask_log, batches, sites, programs, session, account, verification, "user" RESTART IDENTITY CASCADE`);
  }

  // 1. reference data
  await db.insert(schema.programs).values(PROGRAMS.map((p) => ({ ...p, eligibility: p.eligibility })));
  const sites = JSON.parse(fs.readFileSync("data/reference/sites.json", "utf8")) as { id: string; kind: string; name: string; district: string; city: string; program?: string }[];
  for (let i = 0; i < sites.length; i += 500) await db.insert(schema.sites).values(sites.slice(i, i + 500).map((s) => ({ ...s, district: s.district?.toLowerCase(), program: s.program ?? null })));
  const batches = JSON.parse(fs.readFileSync("data/reference/batches.json", "utf8"));
  for (let i = 0; i < batches.length; i += 500) await db.insert(schema.batches).values(batches.slice(i, i + 500));
  console.log(`· reference data: ${PROGRAMS.length} programs, ${sites.length} sites, ${batches.length} batches`);

  // 2. staff
  const auth = await getAuth();
  const staff = [
    { email: "admin@nirmaan.org", name: "Anitha Rao", role: "admin", program: null, title: "Head of M&E" },
    { email: "school@nirmaan.org", name: "Srikanth Goud", role: "manager", program: "SCHOOL", title: "School Adoption lead" },
    { email: "skills@nirmaan.org", name: "Farah Siddiqui", role: "manager", program: "SKILLS", title: "Skill centres manager" },
    { email: "wit@nirmaan.org", name: "Deepa Varma", role: "manager", program: "WIT", title: "Women in Tech manager" },
    { email: "hiring@nirmaan.org", name: "Rahul Naidu", role: "manager", program: "HIRING", title: "Impact Hiring manager" },
    { email: "steward@nirmaan.org", name: "Kavitha Reddy", role: "steward", program: null, title: "Data steward" },
    { email: "funder@hysea.org", name: "HYSEA CSR desk", role: "viewer", program: null, title: "Funder (read-only)" },
  ];
  for (const s of staff) {
    await auth.api.signUpEmail({ body: { email: s.email, password: "nirmaan123", name: s.name } });
    await db.execute(sql`UPDATE "user" SET role = ${s.role}, program = ${s.program}, email_verified = true WHERE email = ${s.email}`);
  }
  console.log(`· ${staff.length} staff accounts (password: nirmaan123)`);

  // 3. migrate legacy portals, oldest systems first
  const ctx = emptyContext();
  for (const b of batches) ctx.batchIds.set(b.id, { program: b.program, capacity: b.capacity, course: b.course, startDate: b.startDate });
  const files: [string, string][] = [
    ["school_adoption_students.xlsx", "school_adoption_v1"],
    ["skill_centres_enrollments.csv", "nsk_mis_v1"],
    ["shiksha_registrations.csv", "shiksha_v1"],
    ["impact_hiring_jobseekers.json", "impact_hiring_v1"],
  ];
  for (const [file, adapterId] of files) {
    const full = path.join("data", "legacy", file);
    const parsed = await parseFile(file, fs.readFileSync(full));
    const adapter = ADAPTERS.find((a) => a.id === adapterId)!;
    const records = parsed.rows.map((r) => adapter.toCanonical(r));
    const res = await ingest(records, { portal: adapter.portal, channel: "migration", actor: "steward@nirmaan.org", fileName: file, adapterId, dryRun: false }, ctx);
    const c = res.counts;
    console.log(
      `· ${file.padEnd(32)} ${String(res.total).padStart(6)} rows → new ${c.new}, linked ${c.linked}, review ${c.review}, unchanged ${c.unchanged + c.duplicate_in_file}, rejected ${c.rejected}  (${(res.durationMs / 1000).toFixed(1)}s)`,
    );
  }

  // 4. reach-out lists
  const o = await computeOutreach();
  console.log(`· reach-out items: ${o.items}`);
  await audit("system", "seed.complete", "database", null, { seconds: Math.round((Date.now() - t0) / 1000) });

  const [{ n }] = (await db.execute(sql`SELECT count(*)::int AS n FROM persons WHERE status = 'active'`)).rows as { n: number }[];
  const [{ r }] = (await db.execute(sql`SELECT count(*)::int AS r FROM source_records`)).rows as { r: number }[];
  console.log(`\n✓ ${n.toLocaleString("en-IN")} people (N1 IDs) from ${r.toLocaleString("en-IN")} portal records in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  await closeDb();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
