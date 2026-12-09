import { parseFile } from "@/lib/import/parse";
import { adapterById } from "@/lib/import/adapters";
import { ingest, withLock, type IngestSummary } from "@/lib/import/ingest";
import { computeOutreach } from "@/lib/outreach";
import { announce } from "@/lib/live";
import { apiStaff } from "@/lib/session";
import type { ProgramCode } from "@/lib/programs";

export const maxDuration = 300;

/** Step 2: preview (dryRun) or commit. A preview never writes anything. */
export async function POST(req: Request) {
  const staff = await apiStaff(["admin", "manager", "steward"]);
  if (staff instanceof Response) return staff;
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Choose a file" }, { status: 400 });
  const adapter = adapterById(String(form.get("adapterId") ?? "generic"));
  if (!adapter) return Response.json({ error: "Unknown format" }, { status: 400 });
  const mapping = form.get("mapping") ? (JSON.parse(String(form.get("mapping"))) as Record<string, string>) : undefined;
  const dryRun = form.get("dryRun") !== "false";
  const enforce = form.get("enforceEligibility") === "true";
  const portal = String(form.get("program") || adapter.portal) as ProgramCode;
  if (adapter.id === "generic" && !mapping?.fullName && !(mapping?.firstName && mapping?.lastName)) return Response.json({ error: "Map the name column first" }, { status: 400 });

  // managers upload for their own program only
  if (staff.role === "manager" && staff.program && portal !== staff.program)
    return Response.json({ error: `You manage ${staff.program}; choose that program for this upload` }, { status: 403 });

  try {
    const parsed = await parseFile(file.name, Buffer.from(await file.arrayBuffer()));
    const records = parsed.rows.map((r) => {
      const rec = adapter.toCanonical(r, mapping);
      if (adapter.id === "generic") {
        rec.portal = portal;
        if (rec.enrollment) rec.enrollment.program = portal;
      }
      return rec;
    });
    const n1Hints: Record<number, string | undefined> = {};
    const hintCol = mapping?.n1Id;
    if (hintCol) parsed.rows.forEach((r, i) => (n1Hints[i] = String(r[hintCol] ?? "") || undefined));

    const summary: IngestSummary = await withLock(() =>
      ingest(records, { portal, channel: "bulk_upload", actor: staff.email, fileName: file.name, adapterId: adapter.id, mapping, dryRun, enforceEligibility: enforce, n1Hints }),
    );

    if (!dryRun) {
      await computeOutreach(summary.touched);
      await announce(staff.email, "import.commit.live", {
        title: `${staff.name} uploaded ${file.name}`,
        detail: `${summary.counts.new} new · ${summary.counts.linked} linked to existing people · ${summary.counts.review} to review · ${summary.counts.rejected} rejected`,
        program: portal,
      });
    }
    return Response.json({ ...summary, rows: summary.rows.slice(0, 1500), truncated: summary.rows.length > 1500, dryRun });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
