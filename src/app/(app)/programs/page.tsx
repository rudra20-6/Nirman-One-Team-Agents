import { requireStaff } from "@/lib/session";
import { PROGRAMS } from "@/lib/programs";
import { programRules } from "@/lib/person";
import { PageHeader, Panel, ProgramChip } from "@/components/ui/kit";
import { RulesEditor } from "@/components/programs/rules-editor";

export default async function Programs() {
  const staff = await requireStaff();
  const rules = await programRules();
  const progs = PROGRAMS.filter((p) => p.code !== "HELPLINE");
  const all = progs.map((p) => p.code);
  return (
    <>
      <PageHeader
        eyebrow="Programs & eligibility"
        title="Who each program is for"
        lede="Each program has its own rules. They are applied to sign-ups, bulk uploads and the reach-out lists, and each person's profile shows which rules they pass or fail and why. Missing information shows as “needs info”, never as a rejection."
      />
      <div className="space-y-6">
        {progs.map((p) => (
          <Panel key={p.code}>
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-rule pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <ProgramChip code={p.code} />
                  <h2 className="font-display text-[20px]">{p.name}</h2>
                </div>
                <p className="mt-1 max-w-2xl text-[12.5px] text-muted">{p.description}</p>
              </div>
              <div className="text-right text-[11.5px] text-muted">
                Own portal: <span className="text-ink-2">{p.portalName}</span>
                <br />
                Old ID looks like <span className="font-mono text-ink-2">{p.portalIdExample}</span>
              </div>
            </div>
            <RulesEditor code={p.code} initial={rules[p.code]} canEdit={staff.role === "admin"} allPrograms={all} />
          </Panel>
        ))}
      </div>
    </>
  );
}
