import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { requireStaff } from "@/lib/session";
import { ADAPTERS } from "@/lib/import/adapters";
import { PageHeader, Panel, PanelTitle, ProgramChip, Table, fmt } from "@/components/ui/kit";
import { Uploader } from "@/components/import/uploader";

export default async function ImportPage() {
  const staff = await requireStaff(["admin", "manager", "steward"]);
  const history = await rows<{ id: number; portal: string; file_name: string; channel: string; rows_total: number; stats: { counts?: Record<string, number> }; created_by: string; created_at: string }>(sql`
    SELECT id, portal, file_name, channel, rows_total, stats, created_by, created_at FROM import_runs ORDER BY id DESC LIMIT 12`);
  const lock = staff.role === "manager" && !!staff.program;
  return (
    <>
      <PageHeader
        eyebrow="Bulk upload"
        title="Add people from a spreadsheet"
        lede="Upload a portal export or any sheet of applicants. Each row is matched against everyone already in Nirmaan One, so someone who is already known keeps their N1 ID instead of getting a second one."
      />
      <Uploader defaultProgram={lock ? staff.program! : "SKILLS"} lockProgram={lock} />

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_360px]">
        <Panel pad={false}>
          <div className="p-5 pb-0">
            <PanelTitle note="Every upload is logged and can be traced from a person's profile">Recent uploads</PanelTitle>
          </div>
          <Table>
            <thead>
              <tr>
                <th>File</th>
                <th>Program</th>
                <th className="text-right">Rows</th>
                <th>Result</th>
                <th>By</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id}>
                  <td className="font-mono text-[12px]">{h.file_name}</td>
                  <td>
                    <ProgramChip code={h.portal} />
                  </td>
                  <td className="text-right font-mono text-[12px]">{fmt(h.rows_total)}</td>
                  <td className="text-[12px] text-ink-2">
                    {h.stats.counts ? `${fmt(h.stats.counts.new)} new · ${fmt(h.stats.counts.linked)} linked · ${fmt(h.stats.counts.review)} review · ${fmt(h.stats.counts.rejected)} rejected` : "—"}
                  </td>
                  <td className="text-[12px] text-muted">{h.channel === "migration" ? "Migration" : h.created_by}</td>
                  <td className="font-mono text-[11px] text-muted">{new Date(h.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Panel>
        <Panel>
          <PanelTitle note="Recognised automatically from the column headings">Known portal formats</PanelTitle>
          <ul className="space-y-3">
            {ADAPTERS.map((a) => (
              <li key={a.id}>
                <div className="flex items-center gap-2">
                  <ProgramChip code={a.portal} />
                  <span className="text-[12.5px] font-medium">{a.label}</span>
                </div>
                <p className="mt-1 text-[12px] text-muted">{a.description}</p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
