"use client";

import { useEffect, useState } from "react";
import type { EligibilityRules } from "@/lib/eligibility";
import { PageHeader, Panel, ProgramChip } from "@/components/ui/kit";
import { RulesEditor } from "@/components/programs/rules-editor";
import { AddProgramButton, type ProgramItem } from "@/components/programs/add-program-button";

export function ProgramsView({
  initialPrograms,
  initialRules,
  canEdit,
}: {
  initialPrograms: ProgramItem[];
  initialRules: Record<string, EligibilityRules>;
  canEdit: boolean;
}) {
  const [programs, setPrograms] = useState<ProgramItem[]>(initialPrograms);
  const [rulesByCode, setRulesByCode] = useState<Record<string, EligibilityRules>>(initialRules);

  useEffect(() => {
    setPrograms(initialPrograms);
  }, [initialPrograms]);

  useEffect(() => {
    setRulesByCode(initialRules);
  }, [initialRules]);

  function handleCreated(program: ProgramItem) {
    setPrograms((prev) => (prev.some((p) => p.code === program.code) ? prev : [program, ...prev]));
    setRulesByCode((prev) => ({ ...prev, [program.code]: program.eligibility ?? {} }));
  }

  const allCodes = programs.map((p) => p.code);

  return (
    <>
      <PageHeader
        eyebrow="Programs & eligibility"
        title="Who each program is for"
        lede="Each program has its own rules. They are applied to sign-ups, bulk uploads and the reach-out lists, and each person's profile shows which rules they pass or fail and why. Missing information shows as “needs info”, never as a rejection."
        actions={canEdit ? <AddProgramButton onCreated={handleCreated} /> : undefined}
      />
      <div className="space-y-6">
        {programs.map((p) => (
          <Panel key={p.code}>
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-rule pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <ProgramChip code={p.code} label={p.shortName} color={p.color} />
                  <h2 className="font-display text-[20px]">{p.name}</h2>
                </div>
                <p className="mt-1 max-w-2xl text-[12.5px] text-muted">{p.description}</p>
              </div>
              <div className="text-right text-[11.5px] text-muted">
                Code: <span className="font-mono text-ink-2">{p.code}</span>
              </div>
            </div>
            <RulesEditor
              code={p.code}
              initial={rulesByCode[p.code] ?? p.eligibility ?? {}}
              canEdit={canEdit}
              allPrograms={allCodes}
            />
          </Panel>
        ))}
      </div>
    </>
  );
}
