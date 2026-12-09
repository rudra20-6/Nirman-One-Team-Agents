/**
 * Scores identity resolution against the generator's hidden truth (data/_truth/truth.json).
 * Pairwise precision / recall: two portal records are a "pair" if they belong to the same real person.
 *
 *   npm run eval:match
 */
import fs from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";

for (const line of fs.existsSync(".env") ? fs.readFileSync(".env", "utf8").split(/\r?\n/) : []) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
}

async function main() {
  const { getDb, closeDb } = await import("../src/db/client");
  const truth = JSON.parse(fs.readFileSync(path.join("data", "_truth", "truth.json"), "utf8")) as { records: Record<string, number> };
  const db = await getDb();
  const recs = (await db.execute(sql`SELECT portal, portal_record_id AS pid, n1_id AS n1, match_rule AS rule FROM source_records`)).rows as { portal: string; pid: string; n1: string; rule: string }[];
  const reviews = (await db.execute(sql`SELECT r.candidate_n1, r.provisional_n1, r.status, s.portal, s.portal_record_id AS pid FROM match_reviews r JOIN source_records s ON s.id = r.source_record_id`)).rows as { candidate_n1: string; provisional_n1: string; status: string; portal: string; pid: string }[];

  const pidOf = (r: { portal: string; pid: string }) => truth.records[`${r.portal}:${r.pid}`];
  const scored = recs.filter((r) => pidOf(r) !== undefined);
  const byN1 = new Map<string, number[]>();
  const byPid = new Map<number, string[]>();
  for (const r of scored) {
    const pid = pidOf(r);
    (byN1.get(r.n1) ?? byN1.set(r.n1, []).get(r.n1)!).push(pid);
    (byPid.get(pid) ?? byPid.set(pid, []).get(pid)!).push(r.n1);
  }
  const pairs = (n: number) => (n * (n - 1)) / 2;
  let predicted = 0;
  let tp = 0;
  for (const pids of byN1.values()) {
    predicted += pairs(pids.length);
    const c = new Map<number, number>();
    for (const p of pids) c.set(p, (c.get(p) ?? 0) + 1);
    for (const k of c.values()) tp += pairs(k);
  }
  let actual = 0;
  for (const n1s of byPid.values()) actual += pairs(n1s.length);
  const precision = predicted ? tp / predicted : 1;
  const recall = actual ? tp / actual : 1;
  const f1 = (2 * precision * recall) / (precision + recall);

  // pairs waiting in the review queue: would accepting them be right?
  const n1ToPid = new Map<string, number>();
  for (const r of scored) n1ToPid.set(r.n1, pidOf(r));
  let revSame = 0;
  let revDiff = 0;
  for (const rv of reviews) {
    const a = n1ToPid.get(rv.candidate_n1);
    const b = pidOf(rv);
    if (a === undefined || b === undefined) continue;
    if (a === b) revSame++;
    else revDiff++;
  }
  const recallIfReviewed = actual ? (tp + revSame) / actual : 1; // rough: each correct review merge restores ≥1 pair

  const people = new Set(scored.map(pidOf)).size;
  console.log(`records scored        ${scored.length.toLocaleString("en-IN")}  (real people behind them: ${people.toLocaleString("en-IN")}, N1 IDs issued: ${byN1.size.toLocaleString("en-IN")})`);
  console.log(`true pairs            ${actual.toLocaleString("en-IN")}`);
  console.log(`linked pairs          ${predicted.toLocaleString("en-IN")}  (correct ${tp.toLocaleString("en-IN")})`);
  console.log(`precision             ${(precision * 100).toFixed(2)}%   (of links made, how many are right)`);
  console.log(`recall                ${(recall * 100).toFixed(2)}%   (of true links, how many were made automatically)`);
  console.log(`F1                    ${(f1 * 100).toFixed(2)}%`);
  console.log(`review queue          ${reviews.length}  → same person ${revSame}, different people ${revDiff}`);
  console.log(`recall after reviews  ~${(recallIfReviewed * 100).toFixed(2)}%   (if the steward accepts the correct ones)`);
  fs.mkdirSync("data/reports", { recursive: true });
  fs.writeFileSync("data/reports/matching_eval.json", JSON.stringify({ at: new Date().toISOString(), records: scored.length, people, n1Ids: byN1.size, precision, recall, f1, review: { total: reviews.length, samePerson: revSame, differentPeople: revDiff } }, null, 1));
  await closeDb();

  // The quality gate: CI runs this script, so a drop below these floors fails the build.
  const minP = Number(process.env.EVAL_MIN_PRECISION ?? 0.98);
  const minR = Number(process.env.EVAL_MIN_RECALL ?? 0.9);
  if (precision < minP || recall < minR) {
    console.error(`\nMatching quality is below the floor (precision >= ${(minP * 100).toFixed(1)}%, recall >= ${(minR * 100).toFixed(1)}%).`);
    process.exit(1);
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
