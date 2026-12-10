"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, X } from "@phosphor-icons/react";
import type { EligibilityRules } from "@/lib/eligibility";
import { EDUCATION_LEVELS, EDUCATION_LABEL } from "@/lib/programs";
import { btnClass, cx } from "@/components/ui/kit";

export interface ProgramItem {
  code: string;
  name: string;
  shortName: string;
  description: string;
  portalName: string;
  portalIdExample: string;
  stage: number;
  color: string;
  eligibility: EligibilityRules;
}

const PRESET_COLORS = ["#c8552b", "#178a6a", "#c4880f", "#2a6fd0", "#7c3aed", "#0d9488"];
const field = "mt-1 h-9 w-full rounded-[7px] border border-rule-strong bg-panel px-3 text-[13px] outline-none focus:border-brand";
const smallBox = "h-8 rounded-[6px] border border-rule-strong bg-panel px-2 text-[13px] outline-none focus:border-brand";

function toProgramCode(value: string) {
  return value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 24);
}

export function AddProgramButton({ onCreated }: { onCreated?: (program: ProgramItem) => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  const [code, setCode] = useState("");
  const [codeEdited, setCodeEdited] = useState(false);
  const [shortEdited, setShortEdited] = useState(false);
  const [description, setDescription] = useState("");
  const [color, setColor] = useState("#2a6fd0");
  const [rules, setRules] = useState<EligibilityRules>({});

  function reset() {
    setName("");
    setShortName("");
    setCode("");
    setCodeEdited(false);
    setShortEdited(false);
    setDescription("");
    setColor("#2a6fd0");
    setRules({});
  }

  function handleNameChange(value: string) {
    setName(value);
    if (!codeEdited) setCode(toProgramCode(value));
    if (!shortEdited) setShortName(value.slice(0, 40));
  }

  const num = (k: "minAge" | "maxAge" | "passoutWithinYears") => (e: React.ChangeEvent<HTMLInputElement>) =>
    setRules((s) => ({ ...s, [k]: e.target.value === "" ? undefined : Number(e.target.value) }));

  const flag = (k: "requirePhone" | "requireGuardianPhone" | "requireGuardianConsentUnder18") => (e: React.ChangeEvent<HTMLInputElement>) =>
    setRules((s) => ({ ...s, [k]: e.target.checked || undefined }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/programs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          code: (code || toProgramCode(name)).trim().toUpperCase(),
          name: name.trim(),
          shortName: (shortName || name).trim(),
          description: description.trim(),
          color,
          eligibility: rules,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error ?? "Could not create program");
        return;
      }
      if (body.program && onCreated) {
        onCreated(body.program as ProgramItem);
      }
      toast.success(`Program "${(shortName || name).trim()}" added.`);
      reset();
      setOpen(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  const modal = open ? (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Add new program"
      onMouseDown={() => setOpen(false)}
    >
      <form
        onSubmit={submit}
        onMouseDown={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[14px] border border-rule bg-panel p-6 shadow-xl"
      >
        <div className="mb-4 flex items-start justify-between gap-3 border-b border-rule pb-3">
          <div>
            <div className="eyebrow">Programs</div>
            <h2 className="font-display text-[22px] leading-tight">Add new program</h2>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close"
            className="rounded-md p-1 text-muted hover:bg-paper hover:text-ink"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-5 text-[13px]">
          <div>
            <div className="eyebrow mb-2">Program details</div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="sm:col-span-2">
                Program name *
                <input
                  required
                  maxLength={120}
                  placeholder="e.g. Digital Literacy"
                  className={field}
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                />
              </label>

              <label>
                Short name *
                <input
                  required
                  maxLength={40}
                  placeholder="e.g. Digital Literacy"
                  className={field}
                  value={shortName}
                  onChange={(e) => {
                    setShortEdited(true);
                    setShortName(e.target.value);
                  }}
                />
              </label>

              <label>
                Program code *
                <input
                  required
                  maxLength={24}
                  pattern="[A-Za-z0-9_]{2,24}"
                  placeholder="e.g. DIGITAL_LITERACY"
                  className={cx(field, "font-mono uppercase")}
                  value={code}
                  onChange={(e) => {
                    setCodeEdited(true);
                    setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ""));
                  }}
                />
              </label>

              <label className="sm:col-span-2">
                Description / Details
                <textarea
                  rows={2}
                  maxLength={400}
                  placeholder="Describe what this program offers and who it serves"
                  className="mt-1 w-full rounded-[7px] border border-rule-strong bg-panel p-2.5 text-[13px] outline-none focus:border-brand"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </label>

              <div className="sm:col-span-2">
                <span className="block">Badge color</span>
                <div className="mt-2 flex items-center gap-2">
                  {PRESET_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      aria-label={`Select color ${c}`}
                      className={cx(
                        "h-6 w-6 rounded-full border-2 transition-transform",
                        color === c ? "scale-110 border-ink" : "border-transparent",
                      )}
                      style={{ background: c }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-rule pt-4">
            <div className="eyebrow mb-3">Eligibility criteria</div>
            <div className="grid grid-cols-[150px_1fr] items-center gap-x-3 gap-y-2.5">
              <span className="text-ink-2">Age between</span>
              <span className="flex items-center gap-2">
                <input type="number" min={0} max={100} className={cx(smallBox, "w-20")} value={rules.minAge ?? ""} onChange={num("minAge")} />
                <span>and</span>
                <input type="number" min={0} max={100} className={cx(smallBox, "w-20")} value={rules.maxAge ?? ""} onChange={num("maxAge")} />
              </span>

              <span className="text-ink-2">Gender</span>
              <span className="flex gap-3">
                {(["F", "M", "O"] as const).map((g) => (
                  <label key={g} className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      className="accent-brand"
                      checked={!rules.genders || rules.genders.includes(g)}
                      onChange={(e) => {
                        const cur = rules.genders ?? ["F", "M", "O"];
                        const next = e.target.checked ? [...cur, g] : cur.filter((x) => x !== g);
                        setRules((s) => ({
                          ...s,
                          genders: next.length === 3 || next.length === 0 ? undefined : (next as ("F" | "M" | "O")[]),
                        }));
                      }}
                    />
                    {g === "F" ? "Women" : g === "M" ? "Men" : "Other"}
                  </label>
                ))}
              </span>

              <span className="text-ink-2">Minimum education</span>
              <select
                className={cx(smallBox, "w-52")}
                value={rules.minEducation ?? ""}
                onChange={(e) => setRules((s) => ({ ...s, minEducation: e.target.value || undefined }))}
              >
                <option value="">None</option>
                {EDUCATION_LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {EDUCATION_LABEL[l]}
                  </option>
                ))}
              </select>

              <span className="text-ink-2">Passed out within</span>
              <span className="flex items-center gap-2">
                <input type="number" min={0} max={30} className={cx(smallBox, "w-20")} value={rules.passoutWithinYears ?? ""} onChange={num("passoutWithinYears")} />
                <span>years</span>
              </span>

              <span className="text-ink-2">Must have</span>
              <span className="flex flex-col gap-1">
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" className="accent-brand" checked={!!rules.requirePhone} onChange={flag("requirePhone")} /> own mobile number
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" className="accent-brand" checked={!!rules.requireGuardianPhone} onChange={flag("requireGuardianPhone")} /> guardian mobile
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" className="accent-brand" checked={!!rules.requireGuardianConsentUnder18} onChange={flag("requireGuardianConsentUnder18")} /> guardian consent if under 18
                </label>
              </span>

              <span className="text-ink-2">Eligibility note</span>
              <input
                maxLength={400}
                placeholder="e.g. Age 18–25, Class 12 pass"
                className={cx(smallBox, "w-full")}
                value={rules.notes ?? ""}
                onChange={(e) => setRules((s) => ({ ...s, notes: e.target.value || undefined }))}
              />
            </div>
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2 border-t border-rule pt-4">
          <button type="button" onClick={() => setOpen(false)} className={btnClass("secondary")}>
            Cancel
          </button>
          <button type="submit" disabled={saving} className={btnClass("primary")}>
            {saving ? "Saving…" : "Save program"}
          </button>
        </div>
      </form>
    </div>
  ) : null;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btnClass("primary")}>
        <Plus size={15} weight="bold" />
        Add program
      </button>
      {typeof document !== "undefined" && modal ? createPortal(modal, document.body) : null}
    </>
  );
}
