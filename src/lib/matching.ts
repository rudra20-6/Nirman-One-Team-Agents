/**
 * Identity resolution: is this incoming record a person we already know?
 *
 * Probabilistic record linkage (Fellegi-Sunter): every field comparison lands on a level, each level carries a
 * weight log2(m/u) (how much more likely that agreement is for the same person than for two different people),
 * the weights add up with a prior, and the total becomes a probability. The per-field weights are kept so the
 * review screen can show exactly why two records were linked.
 *
 * The same scorer runs for bulk migration (candidates from the in-memory MatchIndex) and for a live signup
 * (candidates from SQL), so a person gets the same N1 ID either way.
 */
import { districtRegion, jaroWinkler, parseName, phonetic, type DobQuality } from "./normalize";

export interface IdentityFields {
  fullName: string;
  gender: "F" | "M" | "O" | null;
  dob: string | null;
  dobQuality: DobQuality | string | null;
  phone: string | null;
  guardianName: string | null;
  guardianPhone: string | null;
  email: string | null;
  district: string | null;
  sscHallTicket?: string | null;
}

export interface Candidate extends IdentityFields {
  n1Id: string;
}

export type Level = { field: string; level: string; weight: number; detail?: string };

export interface MatchResult {
  n1Id: string;
  score: number; // probability 0..1
  weight: number;
  levels: Level[];
  autoLinkAllowed: boolean;
  blockers: string[];
}

export const AUTO_LINK = 0.95;
export const REVIEW = 0.6;
const PRIOR = -10; // log2 prior odds that a blocked candidate pair is the same person

/* ------------------------------------------------------------------ field comparisons */

function nameLevel(a: string, b: string): Level {
  const A = parseName(a);
  const B = parseName(b);
  if (!A.tokens.length || !B.tokens.length) return { field: "name", level: "missing", weight: 0 };

  // Surname initials ("K. Ravi" vs "Ravi N.") must be compatible with the other record's initials or surname.
  const compatible = (x: typeof A, y: typeof A) =>
    x.initials.every((ini) => y.initials.includes(ini) || y.tokens.some((t) => t[0] === ini && !x.tokens.includes(t)));
  const initialsClash = (A.initials.length > 0 && !compatible(A, B)) || (B.initials.length > 0 && !compatible(B, A));

  if (A.key === B.key) {
    if (initialsClash) return { field: "name", level: "initial_conflict", weight: -4, detail: "Same given name but surname initials differ" };
    return { field: "name", level: "exact", weight: 8, detail: "Same name (order and spelling folded)" };
  }

  const [short, long] = A.tokens.length <= B.tokens.length ? [A, B] : [B, A];
  const used = new Set<number>();
  let matched = 0;
  for (const t of short.tokens) {
    let best = -1;
    let bestScore = 0;
    long.tokens.forEach((u, i) => {
      if (used.has(i)) return;
      const s = jaroWinkler(t, u);
      if (s > bestScore) {
        bestScore = s;
        best = i;
      }
    });
    if (bestScore >= 0.9 && best >= 0) {
      used.add(best);
      matched++;
    }
  }
  const unmatchedLong = long.tokens.filter((_, i) => !used.has(i));
  const initialsOk =
    short.initials.length === 0 || short.initials.every((ini) => unmatchedLong.some((u) => u[0] === ini) || long.initials.includes(ini));

  if (matched === short.tokens.length && initialsClash) {
    return { field: "name", level: "initial_conflict", weight: -4, detail: "Same given name but surname initials differ" };
  }
  if (matched === short.tokens.length && initialsOk) {
    return {
      field: "name",
      level: "subset",
      weight: 6,
      detail: short.initials.length ? "Same name; initial matches the full surname" : "Same name, one record has an extra part",
    };
  }
  if (matched >= 1) {
    return { field: "name", level: "partial", weight: 1.5, detail: `${matched} of ${short.tokens.length} name parts match` };
  }
  return { field: "name", level: "different", weight: -9, detail: "Names do not match" };
}

function dobLevel(a: IdentityFields, b: IdentityFields): Level {
  if (!a.dob || !b.dob) return { field: "dob", level: "missing", weight: 0 };
  const weak = (q: string | null) => q === "year_only" || q === "from_age" || q === "placeholder";
  const [ya, ma, da] = a.dob.split("-").map(Number);
  const [yb, mb, db] = b.dob.split("-").map(Number);
  if (weak(a.dobQuality) || weak(b.dobQuality)) {
    if (Math.abs(ya - yb) === 0) return { field: "dob", level: "same_year", weight: 2, detail: "Same birth year (one date is approximate)" };
    if (Math.abs(ya - yb) === 1) return { field: "dob", level: "near_year", weight: 0.5, detail: "Birth year differs by 1 (approximate date)" };
    return { field: "dob", level: "conflict", weight: -5, detail: "Birth years far apart" };
  }
  if (a.dob === b.dob) return { field: "dob", level: "exact", weight: 9, detail: "Same date of birth" };
  if (ya === yb && ma === db && da === mb) return { field: "dob", level: "swapped", weight: 6, detail: "Day and month swapped" };
  if (ya === yb && ma === mb) return { field: "dob", level: "same_month", weight: 3, detail: "Same month and year" };
  if (ya === yb) return { field: "dob", level: "same_year", weight: 1, detail: "Same year only" };
  return { field: "dob", level: "conflict", weight: -7, detail: "Different dates of birth" };
}

function phoneLevel(a: IdentityFields, b: IdentityFields): Level {
  const own = (x: IdentityFields) => x.phone;
  if (own(a) && own(b) && own(a) === own(b)) return { field: "phone", level: "own_exact", weight: 9, detail: "Same own mobile number" };
  const fam = new Set([a.phone, a.guardianPhone].filter(Boolean));
  const shared = [b.phone, b.guardianPhone].some((p) => p && fam.has(p));
  if (shared) return { field: "phone", level: "family", weight: 3.5, detail: "Shares a family / guardian number" };
  // a household's number is much more stable than a young person's own SIM
  if (a.guardianPhone && b.guardianPhone && !a.phone && !b.phone)
    return { field: "phone", level: "family_different", weight: -3, detail: "Different household numbers" };
  if ((a.phone || a.guardianPhone) && (b.phone || b.guardianPhone)) return { field: "phone", level: "different", weight: -1, detail: "No common number (numbers change often)" };
  return { field: "phone", level: "missing", weight: 0 };
}

function guardianLevel(a: IdentityFields, b: IdentityFields): Level {
  if (!a.guardianName || !b.guardianName) return { field: "guardian", level: "missing", weight: 0 };
  const A = parseName(a.guardianName).tokens;
  const B = parseName(b.guardianName).tokens;
  const hits = A.filter((t) => B.some((u) => jaroWinkler(t, u) >= 0.92)).length;
  if (hits >= 2) return { field: "guardian", level: "full_match", weight: 4, detail: "Same father / guardian full name" };
  if (hits === 1) return { field: "guardian", level: "first_name", weight: 1.5, detail: "Same father / guardian first name" };
  return { field: "guardian", level: "different", weight: -2.5, detail: "Different guardian names" };
}

function genderLevel(a: IdentityFields, b: IdentityFields): Level {
  if (!a.gender || !b.gender) return { field: "gender", level: "missing", weight: 0 };
  return a.gender === b.gender
    ? { field: "gender", level: "match", weight: 0.5 }
    : { field: "gender", level: "different", weight: -8, detail: "Different gender" };
}

function districtLevel(a: IdentityFields, b: IdentityFields): Level {
  const ra = districtRegion(a.district);
  const rb = districtRegion(b.district);
  if (!ra || !rb) return { field: "district", level: "missing", weight: 0 };
  return ra === rb
    ? { field: "district", level: "match", weight: 1, detail: "Same district (old or new boundaries)" }
    : { field: "district", level: "different", weight: -1.5, detail: "Different district" };
}

function emailLevel(a: IdentityFields, b: IdentityFields): Level | null {
  if (!a.email || !b.email) return null;
  return a.email === b.email
    ? { field: "email", level: "exact", weight: 8, detail: "Same email" }
    : { field: "email", level: "different", weight: -0.5 };
}

function sscLevel(a: IdentityFields, b: IdentityFields): Level | null {
  if (!a.sscHallTicket || !b.sscHallTicket) return null;
  return a.sscHallTicket === b.sscHallTicket
    ? { field: "ssc", level: "exact", weight: 12, detail: "Same SSC hall-ticket number" }
    : { field: "ssc", level: "different", weight: -6, detail: "Different SSC hall-ticket numbers" };
}

/* ------------------------------------------------------------------ scoring */

/** Same number of name parts, no initials, but the folded names are not identical: "Sravani Nalla" vs "Sravya Nalla". */
function closeButDifferent(a: string, b: string): boolean {
  const A = parseName(a);
  const B = parseName(b);
  return A.tokens.length >= 2 && A.tokens.length === B.tokens.length && A.initials.length === 0 && B.initials.length === 0 && A.key !== B.key;
}

export function score(record: IdentityFields, cand: Candidate): MatchResult {
  const levels: Level[] = [
    nameLevel(record.fullName, cand.fullName),
    dobLevel(record, cand),
    phoneLevel(record, cand),
    guardianLevel(record, cand),
    genderLevel(record, cand),
    districtLevel(record, cand),
  ];
  const e = emailLevel(record, cand);
  if (e) levels.push(e);
  const s = sscLevel(record, cand);
  if (s) levels.push(s);

  const weight = PRIOR + levels.reduce((acc, l) => acc + l.weight, 0);
  const p = 1 / (1 + Math.pow(2, -weight));

  // Hard rules: things a probability alone must not override.
  const L = Object.fromEntries(levels.map((l) => [l.field, l.level]));
  const blockers: string[] = [];
  const strongId = L.ssc === "exact" || L.email === "exact" || (L.phone === "own_exact" && L.dob === "exact");
  if (L.gender === "different") blockers.push("Gender differs");
  if (L.dob === "conflict") blockers.push("Dates of birth conflict");
  if ((L.name === "partial" || L.name === "different") && !strongId)
    blockers.push("Given names differ (possible sibling or twin)");
  if (L.name === "initial_conflict" && !strongId) blockers.push("Surname initials differ");
  // Twins often get near-identical names (Sravani / Sravya) and share birth date, guardian and household. A fuzzy name match plus
  // those two alone is not enough: unless a personal phone number agrees, a person decides.
  if ((L.name === "subset" || L.name === "partial") && L.dob === "exact" && L.guardian === "full_match" && L.phone !== "own_exact" && closeButDifferent(record.fullName, cand.fullName))
    blockers.push("Given names are close but not the same, with the same birth date and guardian (possible twins)");
  if (L.ssc === "different") blockers.push("SSC hall-tickets differ");

  return { n1Id: cand.n1Id, score: p, weight, levels, autoLinkAllowed: blockers.length === 0, blockers };
}

export type Decision =
  | { kind: "link"; best: MatchResult }
  | { kind: "review"; best: MatchResult }
  | { kind: "new"; best: MatchResult | null };

export function decide(record: IdentityFields, candidates: Candidate[]): Decision {
  let best: MatchResult | null = null;
  for (const c of candidates) {
    const r = score(record, c);
    if (!best || r.weight > best.weight) best = r;
  }
  if (!best) return { kind: "new", best: null };
  if (best.score >= AUTO_LINK && best.autoLinkAllowed) return { kind: "link", best };
  if (best.score >= REVIEW || (best.score >= AUTO_LINK && !best.autoLinkAllowed)) return { kind: "review", best };
  return { kind: "new", best };
}

/* ------------------------------------------------------------------ blocking */

export function blockingKeys(r: IdentityFields): string[] {
  const keys: string[] = [];
  if (r.phone) keys.push("p:" + r.phone);
  if (r.guardianPhone) keys.push("p:" + r.guardianPhone);
  if (r.email) keys.push("e:" + r.email);
  if (r.sscHallTicket) keys.push("s:" + r.sscHallTicket);
  if (r.dob && r.dobQuality !== "placeholder") keys.push("d:" + r.dob);
  const year = r.dob ? r.dob.slice(0, 4) : "";
  for (const t of parseName(r.fullName).tokens) {
    if (t.length < 3) continue;
    keys.push(`n:${phonetic(t)}:${year}`);
  }
  return keys;
}

/**
 * Candidate index. It holds every record we have seen (a "snapshot"), not just the person's latest details,
 * so a new record is compared with all of a person's old phones, old name spellings and so on.
 * Used for bulk imports and, cached in memory, for live signups.
 */
export class MatchIndex {
  private byKey = new Map<string, number[]>();
  private snaps: Candidate[] = [];
  private persons = new Set<string>();

  add(c: Candidate) {
    const i = this.snaps.push(c) - 1;
    this.persons.add(c.n1Id);
    for (const k of new Set(blockingKeys(c))) {
      let arr = this.byKey.get(k);
      if (!arr) this.byKey.set(k, (arr = []));
      arr.push(i);
    }
  }

  /** re-point snapshots after a merge (from -> to) */
  repoint(from: string, to: string) {
    for (const s of this.snaps) if (s.n1Id === from) s.n1Id = to;
    this.persons.delete(from);
  }

  candidates(r: IdentityFields, limit = 60): Candidate[] {
    const counts = new Map<number, number>();
    for (const k of new Set(blockingKeys(r))) {
      const arr = this.byKey.get(k);
      if (!arr || arr.length > 400) continue; // a key shared by hundreds of records is useless for blocking
      for (const i of arr) counts.set(i, (counts.get(i) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([i]) => this.snaps[i]);
  }

  clone(): MatchIndex {
    const c = new MatchIndex();
    c.snaps = this.snaps.map((s) => ({ ...s }));
    for (const [k, v] of this.byKey) c.byKey.set(k, [...v]);
    c.persons = new Set(this.persons);
    return c;
  }

  get size() {
    return this.persons.size;
  }
  get records() {
    return this.snaps.length;
  }
}
