/**
 * The one path every record takes into Nirmaan One: legacy migration, Excel bulk upload and live signup.
 *
 *   canonical record -> (reject?) -> already known portal ID? -> match against everyone we know
 *   -> link / review / new N1 ID -> survivorship (which value wins) -> write in one transaction
 *
 * Dry runs do the same work on a throwaway copy and write nothing, so the preview numbers are exactly what a
 * commit would do.
 */
import crypto from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";
import { getDb, schema, type DB } from "@/db/client";
import { decide, MatchIndex, type Candidate, type MatchResult } from "../matching";
import { newN1Id, parseN1Id } from "../n1id";
import { parseName, phonetic } from "../normalize";
import { educationRank, PROGRAM_BY_CODE, type ProgramCode } from "../programs";
import { checkEligibility, type EligibilityResult } from "../eligibility";
import { audit } from "../audit";
import type { CanonicalRecord } from "./types";

type PersonRow = typeof schema.persons.$inferInsert & { n1Id: string };

export type Outcome = "new" | "linked" | "review" | "unchanged" | "updated" | "duplicate_in_file" | "rejected";

export interface RowOutcome {
  row: number;
  portalRecordId: string;
  name: string;
  outcome: Outcome;
  n1Id?: string;
  matchedTo?: string;
  score?: number;
  reason?: string;
  warnings: string[];
  eligibility?: EligibilityResult["verdict"];
  eligibilityFails?: string[];
  levels?: MatchResult["levels"];
}

export interface IngestSummary {
  total: number;
  counts: Record<Outcome, number>;
  rejectReasons: Record<string, number>;
  warnings: number;
  people: number; // distinct N1 IDs touched
  rows: RowOutcome[];
  importRunId?: number;
  touched: string[];
  durationMs: number;
}

export interface IngestOptions {
  portal: ProgramCode;
  channel: "migration" | "bulk_upload" | "signup";
  actor: string;
  fileName: string;
  adapterId: string;
  mapping?: Record<string, string>;
  dryRun: boolean;
  /** bulk upload: reject rows whose person is not eligible for the program they are being added to */
  enforceEligibility?: boolean;
  /** caller-supplied N1 ID hint (signup with an ID card / QR) per row index */
  n1Hints?: Record<number, string | undefined>;
}

/* ------------------------------------------------------------------ context: what we already know */

export interface IngestContext {
  index: MatchIndex;
  persons: Map<string, PersonRow>;
  sourceKeys: Map<string, { id: number | null; n1Id: string; rowHash: string }>;
  enrollRefs: Map<string, { n1Id: string }>;
  enrollByN1: Map<string, { program: string; status: string; ref: string }[]>;
  batchIds: Map<string, { program: string; capacity: number; course: string; startDate: string }>;
}

const g = globalThis as unknown as { __n1ctx?: Promise<IngestContext> | null; __n1lock?: Promise<unknown> };

export function emptyContext(): IngestContext {
  return { index: new MatchIndex(), persons: new Map(), sourceKeys: new Map(), enrollRefs: new Map(), enrollByN1: new Map(), batchIds: new Map() };
}

export async function loadContext(db?: DB): Promise<IngestContext> {
  db ??= await getDb();
  const ctx = emptyContext();
  const persons = await db.select().from(schema.persons);
  for (const p of persons) ctx.persons.set(p.n1Id, p as PersonRow);
  const srcs = await db
    .select({ id: schema.sourceRecords.id, portal: schema.sourceRecords.portal, pid: schema.sourceRecords.portalRecordId, n1: schema.sourceRecords.n1Id, hash: schema.sourceRecords.rowHash, norm: schema.sourceRecords.norm })
    .from(schema.sourceRecords);
  for (const s of srcs) {
    if (!s.n1) continue;
    ctx.sourceKeys.set(`${s.portal}:${s.pid}`, { id: s.id, n1Id: s.n1, rowHash: s.hash });
    const person = ctx.persons.get(s.n1);
    if (person && person.status === "active") ctx.index.add({ ...(s.norm as Candidate), n1Id: s.n1 });
  }
  const enr = await db.select({ program: schema.enrollments.program, ref: schema.enrollments.ref, n1: schema.enrollments.n1Id, status: schema.enrollments.status }).from(schema.enrollments);
  for (const e of enr) {
    ctx.enrollRefs.set(`${e.program}|${e.ref}`, { n1Id: e.n1 });
    pushEnroll(ctx, e.n1, { program: e.program, status: e.status, ref: e.ref });
  }
  const batches = await db.select().from(schema.batches);
  for (const b of batches) ctx.batchIds.set(b.id, { program: b.program, capacity: b.capacity, course: b.course, startDate: b.startDate });
  return ctx;
}

/** Shared, cached context for live signups and uploads. Invalidate after merges/splits/seeding. */
export function sharedContext(): Promise<IngestContext> {
  if (!g.__n1ctx) g.__n1ctx = loadContext().catch((e) => {
    g.__n1ctx = null;
    throw e;
  });
  return g.__n1ctx;
}
export function invalidateContext() {
  g.__n1ctx = null;
}

/** Serialise writers: one ingest at a time touches the shared context. */
export function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = g.__n1lock ?? Promise.resolve();
  const next = prev.then(fn, fn);
  g.__n1lock = next.catch(() => undefined);
  return next;
}

function pushEnroll(ctx: IngestContext, n1: string, e: { program: string; status: string; ref: string }) {
  const list = ctx.enrollByN1.get(n1) ?? [];
  const i = list.findIndex((x) => x.program === e.program && x.ref === e.ref);
  if (i >= 0) list[i] = e;
  else list.push(e);
  ctx.enrollByN1.set(n1, list);
}

function cloneContext(ctx: IngestContext): IngestContext {
  // cheap enough for a preview: the index is rebuilt lazily from the same snapshots
  const c = emptyContext();
  for (const [k, v] of ctx.persons) c.persons.set(k, { ...v });
  for (const [k, v] of ctx.sourceKeys) c.sourceKeys.set(k, { ...v });
  for (const [k, v] of ctx.enrollRefs) c.enrollRefs.set(k, { ...v });
  for (const [k, v] of ctx.enrollByN1) c.enrollByN1.set(k, [...v]);
  c.batchIds = ctx.batchIds;
  c.index = ctx.index.clone();
  return c;
}

/* ------------------------------------------------------------------ survivorship */

function nameQuality(name: string | null | undefined): number {
  if (!name) return -99;
  if (/[ఀ-౿]/.test(name)) return -5; // keep a Latin spelling if we have one
  const p = parseName(name);
  return p.tokens.length * 2 - p.initials.length;
}

function personFromRecord(n1Id: string, r: CanonicalRecord, prev: PersonRow | undefined): PersonRow {
  const id = r.identity;
  const now = new Date();
  const p: PersonRow = prev
    ? { ...prev }
    : {
        n1Id,
        fullName: id.fullName,
        status: "active",
        createdAt: now,
        consentReferral: true,
        consentGuardian: false,
        disability: false,
      };
  const asOf = r.asOf ?? "1900-01-01";
  const newer = !p.contactAsOf || asOf >= String(p.contactAsOf);

  if (nameQuality(id.fullName) > nameQuality(p.fullName)) p.fullName = id.fullName;
  if (!p.gender && id.gender) p.gender = id.gender;
  const weak = (q: unknown) => !q || q === "year_only" || q === "from_age" || q === "placeholder" || q === "unknown";
  if (id.dob && (!p.dob || (weak(p.dobQuality) && !weak(id.dobQuality)) || (p.dobQuality === "ambiguous" && id.dobQuality === "exact") || (r.portal === "SCHOOL" && id.dobQuality === "exact"))) {
    p.dob = id.dob;
    p.dobQuality = id.dobQuality as string;
  }
  if (id.phone && (newer || !p.phone)) p.phone = id.phone;
  if (id.email && (newer || !p.email)) p.email = id.email;
  if (id.guardianName && (!p.guardianName || r.portal === "SCHOOL")) p.guardianName = id.guardianName;
  if (id.guardianPhone && (!p.guardianPhone || r.portal === "SCHOOL")) p.guardianPhone = id.guardianPhone;
  if (id.district && (newer || !p.district)) p.district = id.district;
  if (r.person.city && (newer || !p.city)) p.city = r.person.city;
  if (r.person.pincode && (newer || !p.pincode)) p.pincode = r.person.pincode;

  const ed = r.person;
  if (ed.educationLevel) {
    const cur = educationRank(p.educationLevel);
    const inc = educationRank(ed.educationLevel);
    if (inc > cur || (inc === cur && newer)) {
      p.educationLevel = ed.educationLevel;
      p.educationStatus = ed.educationStatus ?? p.educationStatus;
      if (ed.degree) p.degree = ed.degree;
      if (ed.passoutYear) p.passoutYear = ed.passoutYear;
      if (ed.institution) p.institution = ed.institution;
    } else if (inc === cur) {
      p.degree ??= ed.degree;
      p.passoutYear ??= ed.passoutYear;
      p.institution ??= ed.institution;
    }
  }
  if (ed.disability) p.disability = true;
  if (ed.consentGuardian) p.consentGuardian = true;
  if (newer) p.contactAsOf = asOf;

  const name = parseName(p.fullName);
  p.nameKey = name.key;
  p.firstKey = name.tokens[0] ?? null;
  p.phoneticKey = name.tokens.length ? phonetic([...name.tokens].sort((a, b) => b.length - a.length)[0]) : null;
  p.birthYear = p.dob ? Number(String(p.dob).slice(0, 4)) : null;
  p.updatedAt = now;
  return p;
}

/* ------------------------------------------------------------------ the pipeline */

function rowHash(raw: unknown) {
  return crypto.createHash("sha1").update(JSON.stringify(raw, (_k, v) => (v instanceof Date ? v.toISOString() : v))).digest("hex");
}

function uploadRef(r: CanonicalRecord) {
  const id = r.identity;
  const basis = [id.fullName.toLowerCase(), id.dob, id.phone, id.guardianPhone, r.enrollment?.program, r.enrollment?.batchId].join("|");
  return "UPL-" + crypto.createHash("sha1").update(basis).digest("hex").slice(0, 10).toUpperCase();
}

export async function ingest(records: CanonicalRecord[], opts: IngestOptions, given?: IngestContext): Promise<IngestSummary> {
  const t0 = Date.now();
  const shared = given ?? (await sharedContext());
  const ctx = opts.dryRun ? cloneContext(shared) : shared;
  const existingIds = new Set(ctx.persons.keys());
  const counts: Record<Outcome, number> = { new: 0, linked: 0, review: 0, unchanged: 0, updated: 0, duplicate_in_file: 0, rejected: 0 };
  const rejectReasons: Record<string, number> = {};
  const rows: RowOutcome[] = [];
  const touched = new Set<string>();
  let warnings = 0;

  // pending writes
  const personWrites = new Map<string, PersonRow>();
  const srcInserts: { key: string; row: typeof schema.sourceRecords.$inferInsert }[] = [];
  const srcUpdates: { id: number; raw: unknown; norm: unknown; rowHash: string }[] = [];
  const evDeleteSrc: number[] = [];
  const enrollWrites = new Map<string, typeof schema.enrollments.$inferInsert & { srcKey: string }>();
  const eventWrites: (typeof schema.events.$inferInsert & { srcKey: string })[] = [];
  const reviewWrites: { srcKey: string; candidateN1: string; provisionalN1: string; score: number; breakdown: unknown }[] = [];
  const seenInFile = new Map<string, string>();

  const newId = () => {
    let id = newN1Id();
    while (ctx.persons.has(id)) id = newN1Id();
    return id;
  };

  records.forEach((r, i) => {
    const out: RowOutcome = { row: i + 2, portalRecordId: r.portalRecordId, name: r.identity.fullName, outcome: "rejected", warnings: r.warnings };
    warnings += r.warnings.length;
    const reject = (reason: string) => {
      out.outcome = "rejected";
      out.reason = reason;
      counts.rejected++;
      rejectReasons[reason] = (rejectReasons[reason] ?? 0) + 1;
      rows.push(out);
    };
    if (r.reject) return reject(r.reject);

    if (!r.portalRecordId) r.portalRecordId = uploadRef(r);
    out.portalRecordId = r.portalRecordId;
    if (r.enrollment && !r.enrollment.ref) r.enrollment.ref = r.portalRecordId;
    if (r.enrollment?.batchId && !ctx.batchIds.has(r.enrollment.batchId)) {
      r.warnings.push(`Unknown batch code ${r.enrollment.batchId}`);
      r.enrollment.batchId = null;
    }
    const key = `${r.portal}:${r.portalRecordId}`;
    const hash = rowHash(r.raw);

    // the same row twice in one file (e.g. a centre exported twice)
    if (seenInFile.has(key)) {
      if (seenInFile.get(key) === hash) {
        out.outcome = "duplicate_in_file";
        out.reason = "Same row appears earlier in this file";
        out.n1Id = ctx.sourceKeys.get(key)?.n1Id;
        counts.duplicate_in_file++;
        rows.push(out);
        return;
      }
    }
    seenInFile.set(key, hash);

    // already known portal ID: no matching needed, the old ID is the link
    const known = ctx.sourceKeys.get(key);
    let n1Id: string;
    let rule: string;
    let score: number | null = null;
    if (known) {
      n1Id = known.n1Id;
      if (known.rowHash === hash) {
        out.outcome = "unchanged";
        out.n1Id = n1Id;
        counts.unchanged++;
        rows.push(out);
        return;
      }
      out.outcome = "updated";
      rule = "exact_portal_id";
      if (known.id) {
        srcUpdates.push({ id: known.id, raw: r.raw, norm: r.identity, rowHash: hash });
        evDeleteSrc.push(known.id);
      }
      known.rowHash = hash;
    } else {
      const hint = opts.n1Hints?.[i] ? parseN1Id(opts.n1Hints[i]!) : null;
      const hinted = hint && ctx.persons.get(hint)?.status === "active" ? hint : null;
      if (hinted) {
        n1Id = hinted;
        rule = "n1_id_given";
        out.outcome = "linked";
      } else {
        const decision = decide(r.identity, ctx.index.candidates(r.identity));
        score = decision.best?.score ?? null;
        out.score = score ?? undefined;
        out.levels = decision.best?.levels;
        if (decision.kind === "link") {
          n1Id = decision.best.n1Id;
          rule = "auto_link";
          out.outcome = "linked";
          out.matchedTo = n1Id;
        } else {
          n1Id = newId();
          rule = decision.kind === "review" ? "review_pending" : "new";
          out.outcome = decision.kind === "review" ? "review" : "new";
          if (decision.kind === "review") {
            out.matchedTo = decision.best.n1Id;
            out.reason = decision.best.blockers.join("; ") || "Probability between 60% and 95%";
            reviewWrites.push({ srcKey: key, candidateN1: decision.best.n1Id, provisionalN1: n1Id, score: decision.best.score, breakdown: { levels: decision.best.levels, blockers: decision.best.blockers, weight: decision.best.weight } });
          }
        }
      }
    }

    // eligibility for the program this row is being added to (bulk upload / signup)
    if (opts.enforceEligibility && r.enrollment && out.outcome !== "updated") {
      const merged = personFromRecord(n1Id, r, ctx.persons.get(n1Id));
      const res = checkEligibility(
        {
          gender: merged.gender ?? null,
          dob: (merged.dob as string) ?? null,
          educationLevel: merged.educationLevel ?? null,
          educationStatus: merged.educationStatus ?? null,
          degree: merged.degree ?? null,
          passoutYear: merged.passoutYear ?? null,
          phone: merged.phone ?? null,
          guardianPhone: merged.guardianPhone ?? null,
          consentGuardian: !!merged.consentGuardian,
          district: merged.district ?? null,
          enrollments: ctx.enrollByN1.get(n1Id) ?? [],
        },
        PROGRAM_BY_CODE[r.enrollment.program].eligibility,
      );
      out.eligibility = res.verdict;
      out.eligibilityFails = res.checks.filter((c) => c.status === "fail").map((c) => `${c.label}: ${c.detail}`);
      if (res.verdict === "not_eligible") {
        // undo the review we may have queued for this row
        const ri = reviewWrites.findIndex((w) => w.srcKey === key);
        if (ri >= 0) reviewWrites.splice(ri, 1);
        seenInFile.delete(key);
        return reject(`Not eligible for ${PROGRAM_BY_CODE[r.enrollment.program].shortName}`);
      }
    }

    // apply
    const person = personFromRecord(n1Id, r, ctx.persons.get(n1Id));
    ctx.persons.set(n1Id, person);
    personWrites.set(n1Id, person);
    touched.add(n1Id);
    ctx.index.add({ ...r.identity, n1Id });
    if (!known) {
      ctx.sourceKeys.set(key, { id: null, n1Id, rowHash: hash });
      srcInserts.push({
        key,
        row: { portal: r.portal, portalRecordId: r.portalRecordId, n1Id, channel: opts.channel, raw: r.raw, norm: r.identity, matchScore: score, matchRule: rule!, rowHash: hash },
      });
    }
    if (r.enrollment) {
      const ek = `${r.enrollment.program}|${r.enrollment.ref}`;
      enrollWrites.set(ek, {
        n1Id,
        program: r.enrollment.program,
        ref: r.enrollment.ref,
        batchId: r.enrollment.batchId,
        siteId: r.enrollment.siteId,
        course: r.enrollment.course,
        status: r.enrollment.status,
        startedOn: r.enrollment.startedOn,
        endedOn: r.enrollment.endedOn,
        details: r.enrollment.details,
        srcKey: key,
      });
      ctx.enrollRefs.set(ek, { n1Id });
      pushEnroll(ctx, n1Id, { program: r.enrollment.program, status: r.enrollment.status, ref: r.enrollment.ref });
    }
    for (const e of r.events) eventWrites.push({ n1Id, program: e.program, type: e.type, occurredOn: e.date, title: e.title, details: e.details ?? {}, srcKey: key });

    out.n1Id = n1Id;
    if (out.outcome === "updated") counts.updated++;
    else counts[out.outcome]++;
    rows.push(out);
  });

  const summary: IngestSummary = {
    total: records.length,
    counts,
    rejectReasons,
    warnings,
    people: touched.size,
    rows,
    touched: [...touched],
    durationMs: 0,
  };
  if (opts.dryRun) {
    summary.durationMs = Date.now() - t0;
    return summary;
  }

  /* ---------------- write */
  const db = await getDb();
  try {
    await db.transaction(async (tx) => {
      const personRows = [...personWrites.values()];
      for (const chunk of chunks(personRows, 400)) {
        await tx
          .insert(schema.persons)
          .values(chunk)
          .onConflictDoUpdate({
            target: schema.persons.n1Id,
            set: Object.fromEntries(
              ["full_name", "gender", "dob", "dob_quality", "phone", "guardian_name", "guardian_phone", "email", "district", "city", "pincode", "education_level", "education_status", "degree", "passout_year", "institution", "disability", "consent_guardian", "contact_as_of", "name_key", "first_key", "phonetic_key", "birth_year", "updated_at"].map((c) => [
                camel(c),
                sql.raw(`excluded."${c}"`),
              ]),
            ),
          });
      }
      const srcIdByKey = new Map<string, number>();
      for (const chunk of chunks(srcInserts, 400)) {
        const ins = await tx.insert(schema.sourceRecords).values(chunk.map((c) => c.row)).returning({ id: schema.sourceRecords.id, portal: schema.sourceRecords.portal, pid: schema.sourceRecords.portalRecordId });
        for (const r of ins) srcIdByKey.set(`${r.portal}:${r.pid}`, r.id);
      }
      for (const [k, v] of srcIdByKey) {
        const sk = ctx.sourceKeys.get(k);
        if (sk) sk.id = v;
      }
      for (const u of srcUpdates) await tx.update(schema.sourceRecords).set({ raw: u.raw, norm: u.norm, rowHash: u.rowHash }).where(eq(schema.sourceRecords.id, u.id));
      for (const chunk of chunks(evDeleteSrc, 500)) await tx.delete(schema.events).where(inArray(schema.events.sourceRecordId, chunk));
      const srcId = (k: string) => srcIdByKey.get(k) ?? ctx.sourceKeys.get(k)?.id ?? null;

      for (const chunk of chunks([...enrollWrites.values()], 400)) {
        await tx
          .insert(schema.enrollments)
          .values(chunk.map(({ srcKey, ...e }) => ({ ...e, sourceRecordId: srcId(srcKey) })))
          .onConflictDoUpdate({
            target: [schema.enrollments.program, schema.enrollments.ref],
            set: { n1Id: sql.raw(`excluded."n1_id"`), status: sql.raw(`excluded."status"`), details: sql.raw(`excluded."details"`), batchId: sql.raw(`excluded."batch_id"`), course: sql.raw(`excluded."course"`), endedOn: sql.raw(`excluded."ended_on"`), updatedAt: sql`now()` },
          });
      }
      for (const chunk of chunks(eventWrites, 500)) await tx.insert(schema.events).values(chunk.map(({ srcKey, ...e }) => ({ ...e, sourceRecordId: srcId(srcKey) })));
      for (const w of reviewWrites) {
        const sid = srcId(w.srcKey);
        if (sid) await tx.insert(schema.matchReviews).values({ sourceRecordId: sid, candidateN1: w.candidateN1, provisionalN1: w.provisionalN1, score: w.score, breakdown: w.breakdown });
      }
      if (opts.channel !== "signup") {
        const [run] = await tx
          .insert(schema.importRuns)
          .values({ portal: opts.portal, fileName: opts.fileName, channel: opts.channel, rowsTotal: records.length, stats: { counts, rejectReasons, warnings, people: touched.size, newPeople: [...touched].filter((t) => !existingIds.has(t)).length }, mapping: { adapter: opts.adapterId, columns: opts.mapping ?? null }, status: "committed", createdBy: opts.actor })
          .returning({ id: schema.importRuns.id });
        summary.importRunId = run.id;
      }
    });
  } catch (e) {
    invalidateContext();
    throw e;
  }
  if (opts.channel !== "signup")
    await audit(opts.actor, "import.commit", "import_run", String(summary.importRunId), { file: opts.fileName, portal: opts.portal, counts });
  summary.durationMs = Date.now() - t0;
  return summary;
}

function camel(s: string) {
  return s.replace(/_([a-z])/g, (_m, c) => c.toUpperCase());
}

function chunks<T>(arr: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}
