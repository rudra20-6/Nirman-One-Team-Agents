"use client";

import { useState } from "react";
import { toast } from "sonner";
import type { SelfView } from "@/lib/selfservice";
import { btnClass, cx, ProgramDot, Chip } from "@/components/ui/kit";

const TONE: Record<string, "good" | "info" | "warn" | "bad" | "neutral"> = { completed: "good", placed: "good", active: "info", applied: "neutral", dropped: "bad", left_job: "warn" };
const BG: Record<string, string> = { SCHOOL: "bg-sig-peach", SKILLS: "bg-sig-mint", WIT: "bg-sig-yellow", HIRING: "bg-sig-cream" };
const input = "mt-1.5 h-11 w-full rounded-md border border-rule-strong bg-white px-3 text-[15px] outline-none transition-[border-color,box-shadow] focus:border-[#458fff] focus:ring-2 focus:ring-[#458fff]/20";

export function StatusLookup() {
  const [id, setId] = useState("");
  const [dob, setDob] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [v, setV] = useState<SelfView | null>(null);

  async function look(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const r = await fetch("/api/join/status", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, dob }) });
    const j = await r.json();
    setBusy(false);
    if (j.ok) setV(j.view);
    else setErr(j.message);
  }

  async function consent(value: boolean) {
    if (!v) return;
    const r = await fetch("/api/join/status", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, dob, consentReferral: value }) });
    if (r.ok) {
      setV({ ...v, consentReferral: value });
      toast.success(value ? "We may contact you about other programs" : "We won't contact you about other programs");
    } else toast.error("Could not save. Please try again.");
  }

  if (!v)
    return (
      <form onSubmit={look} className="mt-8 space-y-4 rounded-[14px] border border-rule bg-white p-6 shadow-lift">
        {err && <div className="rounded-[8px] bg-bad-soft p-3 text-[14px] text-bad">{err}</div>}
        <label className="block">
          <span className="text-[13px] font-medium">Nirmaan ID or old ID</span>
          <input required value={id} onChange={(e) => setId(e.target.value)} placeholder="N1-XXXX-XXXX, SAP-…, NSK/…" className={cx(input, "font-mono")} autoComplete="off" />
        </label>
        <label className="block">
          <span className="text-[13px] font-medium">Date of birth</span>
          <input required type="date" value={dob} onChange={(e) => setDob(e.target.value)} max={new Date().toISOString().slice(0, 10)} className={input} />
        </label>
        <button disabled={busy} className={cx(btnClass("primary"), "h-11 w-full")}>
          {busy ? "Looking…" : "Show my record"}
        </button>
        <p className="text-[12.5px] text-muted">We only show your own record, and only when the ID and date of birth match. We never show phone numbers here.</p>
      </form>
    );

  return (
    <div className="mt-8 space-y-6">
      <div className="rounded-[14px] bg-sig-dark p-6 text-white">
        <div className="text-[13px] text-white/60">Hello, {v.firstName}</div>
        <div className="mt-1 text-[13px] text-white/60">Your Nirmaan ID</div>
        <div className="mt-1 font-mono text-[28px] tracking-[0.06em]">{v.n1Id}</div>
        <p className="mt-3 max-w-[48ch] text-[14px] text-white/75">This one ID works in every Nirmaan program. Keep it, and give it at any school, centre or portal so you never fill your details twice.</p>
      </div>

      <div>
        <h2 className="mb-3 text-[1.25rem]">Your programs</h2>
        {v.programs.length === 0 ? (
          <p className="text-[14px] text-muted">You are registered, but not in a program yet.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {v.programs.map((p, i) => (
              <div key={i} className={cx("rounded-[12px] p-4", BG[p.program] ?? "bg-sig-gray")}>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[14px] font-medium">
                    <ProgramDot code={p.program} /> {p.programName}
                  </span>
                  <Chip tone={TONE[p.status] ?? "neutral"}>{p.statusLabel}</Chip>
                </div>
                {p.course && <div className="mt-2 text-[14px]">{p.course}</div>}
                {p.where && <div className="text-[13px] text-ink/70">{p.where}</div>}
                <div className="mt-1 font-mono text-[12px] text-ink/60">
                  {p.started ?? "?"} → {p.ended ?? "now"}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {v.eligibleFor.length > 0 && (
        <div className="rounded-[12px] border border-rule bg-white p-5">
          <h2 className="text-[1.25rem]">What could come next</h2>
          <p className="mt-1 text-[14px] text-ink-2">Based on your record, you may be eligible for: <b className="font-medium">{v.eligibleFor.map((e) => e.programName).join(", ")}</b>. {v.consentReferral ? "Our team may contact you." : "You have asked us not to contact you."}</p>
        </div>
      )}

      {v.journey.length > 0 && (
        <div>
          <h2 className="mb-3 text-[1.25rem]">Your journey so far</h2>
          <ol className="space-y-2 border-l border-rule pl-5">
            {v.journey.map((j, i) => (
              <li key={i} className="text-[14px]">
                <span className="mr-2 font-mono text-[12px] text-muted">{j.date}</span>
                {j.title}
              </li>
            ))}
          </ol>
        </div>
      )}

      <label className="flex items-start gap-2.5 rounded-[12px] bg-raised p-4 text-[14px]">
        <input type="checkbox" checked={v.consentReferral} onChange={(e) => consent(e.target.checked)} className="mt-1" />
        <span>
          <b className="font-medium">It is fine for Nirmaan to contact me</b> about other programs (courses, jobs) I may be eligible for. You can change this any time.
        </span>
      </label>

      <button onClick={() => setV(null)} className={btnClass("secondary")}>
        Look up another record
      </button>
    </div>
  );
}
