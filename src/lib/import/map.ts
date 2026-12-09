/** Guess which column of an unknown sheet is which field, from header names. The user always confirms. */
import { CANONICAL_FIELDS } from "./types";

const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function suggestMapping(headers: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  const used = new Set<string>();
  // exact synonym first, then "contains" (longer synonyms win), so "Father Mobile" does not become the own mobile
  for (const pass of ["exact", "contains"] as const) {
    for (const f of CANONICAL_FIELDS) {
      if (out[f.key]) continue;
      const syns = [f.key, f.label, ...f.synonyms].map(norm).sort((a, b) => b.length - a.length);
      const hit = headers.find((h) => {
        if (used.has(h)) return false;
        const n = norm(h);
        return pass === "exact" ? syns.includes(n) : syns.some((s) => s.length >= 4 && n.includes(s));
      });
      if (hit) {
        out[f.key] = hit;
        used.add(hit);
      }
    }
  }
  return out;
}
