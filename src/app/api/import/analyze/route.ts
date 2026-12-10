import { parseFile } from "@/lib/import/parse";
import { detectAdapter } from "@/lib/import/adapters";
import { suggestMapping } from "@/lib/import/map";
import { draftAdapter } from "@/lib/import/llm-map";
import { apiStaff } from "@/lib/session";

export const maxDuration = 60;

/** Step 1 of bulk upload: read the file, say which portal export it looks like, propose a column mapping. */
export async function POST(req: Request) {
  const staff = await apiStaff(["admin", "manager", "steward"]);
  if (staff instanceof Response) return staff;
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Choose a file" }, { status: 400 });
  if (file.size > 25 * 1024 * 1024) return Response.json({ error: "File is over 25 MB" }, { status: 400 });
  try {
    const parsed = await parseFile(file.name, Buffer.from(await file.arrayBuffer()));
    if (parsed.rows.length === 0) return Response.json({ error: "No rows found. Is the header in the first row?" }, { status: 400 });
    const det = detectAdapter(parsed.headers);
    // a format we do not know: let the model draft the adapter (headings and masked shapes only; the person reviews it)
    const draft = det ? null : await draftAdapter(parsed.headers, parsed.rows);
    return Response.json({
      fileName: file.name,
      kind: parsed.kind,
      rows: parsed.rows.length,
      headers: parsed.headers,
      sample: parsed.rows.slice(0, 5).map((r) => Object.fromEntries(parsed.headers.map((h) => [h, r[h] instanceof Date ? (r[h] as Date).toISOString().slice(0, 10) : r[h]]))),
      detected: det ? { id: det.adapter.id, label: det.adapter.label, portal: det.adapter.portal, confidence: det.confidence, description: det.adapter.description } : null,
      suggested: draft?.mapping ?? suggestMapping(parsed.headers),
      draft: draft ? { by: draft.by, notes: draft.notes, statusValues: draft.statusValues } : null,
    });
  } catch (e) {
    return Response.json({ error: `Could not read this file: ${(e as Error).message}` }, { status: 400 });
  }
}
