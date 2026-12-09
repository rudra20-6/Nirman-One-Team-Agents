"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle, XCircle, Question } from "@phosphor-icons/react";
import type { EligibilityRules, EligibilityResult } from "@/lib/eligibility";
import { EDUCATION_LEVELS, EDUCATION_LABEL } from "@/lib/programs";
import { btnClass, Chip, cx } from "@/components/ui/kit";

const box = "h-8 rounded-[6px] border border-rule-strong bg-panel px-2 text-[13px] outline-none focus:border-brand";

export function RulesEditor({ code, initial, canEdit, allPrograms }: { code: string; initial: EligibilityRules; canEdit: boolean; allPrograms: string[] }) {
  const [r, setR] = useState<EligibilityRules>(initial);
  const [saving, setSaving] = useState(false);
  const [t, setT] = useState({ gender: "F", age: "20", education: "graduate", degree: "B.Sc", passout: String(new Date().getFullYear() - 1), phone: true, guardian: false });
  const [res, setRes] = useState<EligibilityResult | null>(null);
  const router = useRouter();
  const num = (k: "minAge" | "maxAge" | "passoutWithinYears") => (e: React.ChangeEvent<HTMLInputElement>) => setR((s) => ({ ...s, [k]: e.target.value === "" ? undefined : Number(e.target.value) }));
  const flag = (k: "requirePhone" | "requireGuardianPhone" | "requireGuardianConsentUnder18") => (e: React.ChangeEvent<HTMLInputElement>) => setR((s) => ({ ...s, [k]: e.target.checked || undefined }));

  async function save() {
    setSaving(true);
    const x = await fetch(`/api/programs/${code}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(r) });
    setSaving(false);
    if (!x.ok) return toast.error((await x.json()).error);
    toast.success("Rules saved. New sign-ups, uploads and reach-out lists use them now.");
    router.refresh();
  }

  async function test() {
    const year = new Date().getFullYear() - Number(t.age);
    const x = await fetch(`/api/programs/${code}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        rules: r,
        profile: { gender: t.gender, dob: `${year}-06-15`, educationLevel: t.education, degree: t.degree || null, passoutYear: Number(t.passout) || null, phone: t.phone ? "9876543210" : null, guardianPhone: t.guardian ? "9876543211" : null, consentGuardian: t.guardian, district: null, enrollments: [] },
      }),
    });
    setRes(await x.json());
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div>
        <div className="eyebrow mb-3">Rules</div>
        <div className="grid grid-cols-[150px_1fr] items-center gap-x-3 gap-y-2.5 text-[13px]">
          <span className="text-ink-2">Age between</span>
          <span className="flex items-center gap-2">
            <input disabled={!canEdit} type="number" className={cx(box, "w-16")} value={r.minAge ?? ""} onChange={num("minAge")} /> and <input disabled={!canEdit} type="number" className={cx(box, "w-16")} value={r.maxAge ?? ""} onChange={num("maxAge")} />
          </span>
          <span className="text-ink-2">Gender</span>
          <span className="flex gap-3">
            {(["F", "M", "O"] as const).map((g) => (
              <label key={g} className="flex items-center gap-1">
                <input disabled={!canEdit} type="checkbox" className="accent-brand" checked={!r.genders || r.genders.includes(g)} onChange={(e) => {
                  const cur = r.genders ?? ["F", "M", "O"];
                  const next = e.target.checked ? [...cur, g] : cur.filter((x) => x !== g);
                  setR((s) => ({ ...s, genders: next.length === 3 || next.length === 0 ? undefined : (next as ("F" | "M" | "O")[]) }));
                }} />
                {g === "F" ? "Women" : g === "M" ? "Men" : "Other"}
              </label>
            ))}
          </span>
          <span className="text-ink-2">Minimum education</span>
          <select disabled={!canEdit} className={cx(box, "w-48")} value={r.minEducation ?? ""} onChange={(e) => setR((s) => ({ ...s, minEducation: e.target.value || undefined }))}>
            <option value="">None</option>
            {EDUCATION_LEVELS.map((l) => (
              <option key={l} value={l}>
                {EDUCATION_LABEL[l]}
              </option>
            ))}
          </select>
          <span className="text-ink-2">Passed out within</span>
          <span className="flex items-center gap-2">
            <input disabled={!canEdit} type="number" className={cx(box, "w-16")} value={r.passoutWithinYears ?? ""} onChange={num("passoutWithinYears")} /> years
          </span>
          <span className="text-ink-2">Must have</span>
          <span className="flex flex-col gap-1">
            <label className="flex items-center gap-1.5">
              <input disabled={!canEdit} type="checkbox" className="accent-brand" checked={!!r.requirePhone} onChange={flag("requirePhone")} /> own mobile number
            </label>
            <label className="flex items-center gap-1.5">
              <input disabled={!canEdit} type="checkbox" className="accent-brand" checked={!!r.requireGuardianPhone} onChange={flag("requireGuardianPhone")} /> guardian mobile
            </label>
            <label className="flex items-center gap-1.5">
              <input disabled={!canEdit} type="checkbox" className="accent-brand" checked={!!r.requireGuardianConsentUnder18} onChange={flag("requireGuardianConsentUnder18")} /> guardian consent if under 18
            </label>
          </span>
          <span className="text-ink-2">Not already active in</span>
          <span className="flex flex-wrap gap-3">
            {allPrograms.map((p) => (
              <label key={p} className="flex items-center gap-1">
                <input disabled={!canEdit} type="checkbox" className="accent-brand" checked={!!r.excludeIfActiveIn?.includes(p)} onChange={(e) => setR((s) => ({ ...s, excludeIfActiveIn: e.target.checked ? [...(s.excludeIfActiveIn ?? []), p] : (s.excludeIfActiveIn ?? []).filter((x) => x !== p) }))} />
                {p}
              </label>
            ))}
          </span>
          <span className="text-ink-2">Plain-language note</span>
          <input disabled={!canEdit} className={cx(box, "w-full")} value={r.notes ?? ""} onChange={(e) => setR((s) => ({ ...s, notes: e.target.value }))} />
        </div>
        {canEdit && (
          <button disabled={saving} onClick={save} className={cx(btnClass("primary"), "mt-4")}>
            {saving ? "Saving…" : "Save rules"}
          </button>
        )}
      </div>

      <div className="rounded-[10px] border border-rule bg-paper/60 p-4">
        <div className="eyebrow mb-3">Try it on a made-up person</div>
        <div className="grid grid-cols-2 gap-2.5 text-[12.5px]">
          <label>
            Gender
            <select className={cx(box, "mt-0.5 w-full")} value={t.gender} onChange={(e) => setT({ ...t, gender: e.target.value })}>
              <option value="F">Female</option>
              <option value="M">Male</option>
            </select>
          </label>
          <label>
            Age
            <input type="number" className={cx(box, "mt-0.5 w-full")} value={t.age} onChange={(e) => setT({ ...t, age: e.target.value })} />
          </label>
          <label>
            Education
            <select className={cx(box, "mt-0.5 w-full")} value={t.education} onChange={(e) => setT({ ...t, education: e.target.value })}>
              {EDUCATION_LEVELS.map((l) => (
                <option key={l} value={l}>
                  {EDUCATION_LABEL[l]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Passed out in
            <input className={cx(box, "mt-0.5 w-full")} value={t.passout} onChange={(e) => setT({ ...t, passout: e.target.value })} />
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" className="accent-brand" checked={t.phone} onChange={(e) => setT({ ...t, phone: e.target.checked })} /> has a mobile
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" className="accent-brand" checked={t.guardian} onChange={(e) => setT({ ...t, guardian: e.target.checked })} /> guardian phone + consent
          </label>
        </div>
        <button onClick={test} className={cx(btnClass("secondary", "sm"), "mt-3")}>
          Check
        </button>
        {res && (
          <div className="mt-3">
            <Chip tone={res.verdict === "eligible" ? "good" : res.verdict === "not_eligible" ? "bad" : "warn"}>{res.verdict === "eligible" ? "Eligible" : res.verdict === "not_eligible" ? "Not eligible" : "Needs info"}</Chip>
            <ul className="mt-2 space-y-1">
              {res.checks.map((c) => {
                const I = c.status === "pass" ? CheckCircle : c.status === "fail" ? XCircle : Question;
                return (
                  <li key={c.id} className="flex items-start gap-1.5 text-[12px]">
                    <I size={14} weight="fill" className={cx("mt-px shrink-0", c.status === "pass" ? "text-good" : c.status === "fail" ? "text-bad" : "text-warn")} />
                    <span>
                      {c.label} <span className="text-muted">— {c.detail}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
