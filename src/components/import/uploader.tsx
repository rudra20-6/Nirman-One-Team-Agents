"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { UploadSimple, FileXls, CheckCircle, Warning, ArrowRight, DownloadSimple } from "@phosphor-icons/react";
import { CANONICAL_FIELDS } from "@/lib/import/types";
import { PROGRAMS } from "@/lib/programs";
import { btnClass, Chip, cx, fmt, N1, Panel, ProgramChip } from "@/components/ui/kit";

interface Analysis {
  fileName: string;
  rows: number;
  headers: string[];
  sample: Record<string, unknown>[];
  detected: { id: string; label: string; portal: string; confidence: number; description: string } | null;
  suggested: Record<string, string>;
  draft?: { by: string; notes: string; statusValues: Record<string, string> } | null;
}
interface RowOut {
  row: number;
  portalRecordId: string;
  name: string;
  outcome: string;
  n1Id?: string;
  matchedTo?: string;
  score?: number;
  reason?: string;
  warnings: string[];
  eligibility?: string;
  eligibilityFails?: string[];
}
interface Summary {
  total: number;
  counts: Record<string, number>;
  rejectReasons: Record<string, number>;
  warnings: number;
  people: number;
  rows: RowOut[];
  truncated: boolean;
  dryRun: boolean;
  durationMs: number;
  importRunId?: number;
}

const OUTCOME: Record<string, { label: string; tone: "good" | "info" | "warn" | "bad" | "neutral" | "brand"; hint: string }> = {
  new: { label: "New person", tone: "good", hint: "A new N1 ID will be issued" },
  linked: { label: "Already known", tone: "brand", hint: "Joined to an existing N1 ID" },
  review: { label: "Needs a steward", tone: "warn", hint: "Looks like someone, not sure enough to merge" },
  updated: { label: "Updated", tone: "info", hint: "Same portal ID, details changed" },
  unchanged: { label: "No change", tone: "neutral", hint: "Already in the system exactly like this" },
  duplicate_in_file: { label: "Repeated in file", tone: "neutral", hint: "Same row appears twice in this file" },
  rejected: { label: "Rejected", tone: "bad", hint: "Cannot be imported" },
};

export function Uploader({ defaultProgram, lockProgram }: { defaultProgram: string; lockProgram: boolean }) {
  const [file, setFile] = useState<File | null>(null);
  const [a, setA] = useState<Analysis | null>(null);
  const [adapterId, setAdapterId] = useState("generic");
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [program, setProgram] = useState(defaultProgram);
  const [enforce, setEnforce] = useState(true);
  const [preview, setPreview] = useState<Summary | null>(null);
  const [done, setDone] = useState<Summary | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const [pg, setPg] = useState(1);
  const [sz, setSz] = useState(10);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const reset = () => {
    setFile(null);
    setA(null);
    setPreview(null);
    setDone(null);
    setMapping({});
    setFilter("all");
  };

  async function pick(f: File) {
    reset();
    setFile(f);
    setBusy("Reading the file…");
    const fd = new FormData();
    fd.set("file", f);
    const r = await fetch("/api/import/analyze", { method: "POST", body: fd });
    const j = await r.json();
    setBusy(null);
    if (!r.ok) {
      toast.error(j.error);
      setFile(null);
      return;
    }
    setA(j);
    setAdapterId(j.detected ? j.detected.id : "generic");
    // status words drafted from the file travel in the mapping as "__status:<word>"
    setMapping({ ...j.suggested, ...Object.fromEntries(Object.entries(j.draft?.statusValues ?? {}).map(([k, v]) => [`__status:${k}`, v as string])) });
    if (j.detected && !lockProgram) setProgram(j.detected.portal);
  }

  async function run(dryRun: boolean) {
    if (!file) return;
    setBusy(dryRun ? "Checking every row against the registry…" : "Importing…");
    const fd = new FormData();
    fd.set("file", file);
    fd.set("adapterId", adapterId);
    fd.set("program", program);
    fd.set("dryRun", String(dryRun));
    fd.set("enforceEligibility", String(enforce));
    if (adapterId === "generic") fd.set("mapping", JSON.stringify(mapping));
    const r = await fetch("/api/import/run", { method: "POST", body: fd });
    const j = await r.json();
    setBusy(null);
    if (!r.ok) return toast.error(j.error);
    if (dryRun) setPreview(j);
    else {
      setDone(j);
      setPreview(null);
      toast.success(`Imported ${fmt(j.total - j.counts.rejected)} rows`, { description: `${j.counts.new} new people · ${j.counts.linked} linked to existing` });
      router.refresh();
    }
  }

  const generic = adapterId === "generic";
  const needName = generic && !mapping.fullName && !(mapping.firstName && mapping.lastName);
  const shown = (preview ?? done)?.rows.filter((r) => filter === "all" || r.outcome === filter || (filter === "ineligible" && r.eligibility === "not_eligible")) ?? [];
  const pageNo = Math.min(pg, Math.max(1, Math.ceil(shown.length / sz)));

  return (
    <div className="space-y-6">
      {!a && !done && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            if (e.dataTransfer.files[0]) pick(e.dataTransfer.files[0]);
          }}
          onClick={() => input.current?.click()}
          className={cx("flex cursor-pointer flex-col items-center justify-center rounded-[12px] border-2 border-dashed px-6 py-14 text-center transition-colors", drag ? "border-brand bg-brand-soft" : "border-rule-strong bg-panel hover:border-brand")}
        >
          <input ref={input} type="file" accept=".xlsx,.xlsm,.csv,.json,.jsonl" hidden onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
          <FileXls size={36} className="text-brand" />
          <div className="mt-3 font-display text-[20px]">{busy ?? "Drop an Excel, CSV or JSON file here"}</div>
          <p className="mt-1 max-w-lg text-[13px] text-muted">
            Exports from the old portals are recognised automatically. Any other sheet works too: you confirm which column is which. Nothing is saved until you have seen the preview.
          </p>
          <a href="/api/import/template" onClick={(e) => e.stopPropagation()} className={cx(btnClass("secondary", "sm"), "mt-4")}>
            <DownloadSimple size={13} /> Download the template
          </a>
        </div>
      )}

      {a && !done && (
        <Panel>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <FileXls size={20} className="text-brand" />
                <span className="font-medium">{a.fileName}</span>
                <span className="font-mono text-[12px] text-muted">{fmt(a.rows)} rows</span>
              </div>
              {a.detected ? (
                <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-good">
                  <CheckCircle size={15} weight="fill" /> Recognised as <b className="font-medium">{a.detected.label}</b> ({Math.round(a.detected.confidence * 100)}% of its columns found). {a.detected.description}
                </p>
              ) : (
                <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-warn">
                  <Warning size={15} weight="fill" /> Not a known portal export. Confirm the columns below.
                </p>
              )}
            </div>
            <button onClick={reset} className={btnClass("ghost", "sm")}>
              Choose another file
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3 text-[13px]">
            <label className="flex items-center gap-2">
              <span className="eyebrow">Format</span>
              <select value={adapterId} onChange={(e) => setAdapterId(e.target.value)} className="h-8 rounded-[7px] border border-rule-strong bg-panel px-2">
                {a.detected && <option value={a.detected.id}>{a.detected.label}</option>}
                <option value="generic">Other sheet / bulk-upload template</option>
              </select>
            </label>
            {generic && (
              <label className="flex items-center gap-2">
                <span className="eyebrow">Add people to</span>
                <select value={program} onChange={(e) => setProgram(e.target.value)} disabled={lockProgram} className="h-8 rounded-[7px] border border-rule-strong bg-panel px-2 disabled:opacity-70">
                  {PROGRAMS.filter((p) => p.code !== "HELPLINE").map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {generic && (
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={enforce} onChange={(e) => setEnforce(e.target.checked)} className="accent-brand" />
                Reject people who do not meet the program&apos;s eligibility
              </label>
            )}
          </div>

          {generic && (
            <div className="mt-5">
              {a.draft && (
                <div className="mb-4 rounded-[10px] bg-sig-cream p-4 text-[13px] text-ink">
                  <b className="font-medium">Adapter drafted by {a.draft.by}.</b> It read only the column headings and masked examples of the values, no names or numbers. Check the columns below, then press the button.
                  {a.draft.notes && <div className="mt-1 text-ink/70">Note: {a.draft.notes}</div>}
                </div>
              )}
              <div className="eyebrow mb-2">Which column is which</div>
              <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2 xl:grid-cols-3">
                {CANONICAL_FIELDS.filter((f) => f.key !== "program").map((f) => (
                  <label key={f.key} className="flex items-center justify-between gap-3 text-[12.5px]">
                    <span className={cx(f.required && !mapping[f.key] && needName ? "text-bad" : "text-ink-2")}>
                      {f.label}
                      {f.required && " *"}
                    </span>
                    <select value={mapping[f.key] ?? ""} onChange={(e) => setMapping((m) => ({ ...m, [f.key]: e.target.value }))} className="h-7 w-[150px] rounded-[6px] border border-rule-strong bg-panel px-1.5 text-[12px]">
                      <option value="">— not in file —</option>
                      {a.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>
          )}

          {generic && Object.keys(mapping).some((k) => k.startsWith("__status:")) && (
            <div className="mt-5">
              <div className="eyebrow mb-2">What the status words mean</div>
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                {Object.keys(mapping)
                  .filter((k) => k.startsWith("__status:"))
                  .map((k) => (
                    <label key={k} className="flex items-center gap-2 text-[12.5px]">
                      <span className="rounded-[5px] bg-paper-2 px-1.5 py-0.5 font-mono text-[12px]">{k.slice(9)}</span>→
                      <select value={mapping[k]} onChange={(e) => setMapping((m) => ({ ...m, [k]: e.target.value }))} className="h-7 rounded-[6px] border border-rule-strong bg-panel px-1.5 text-[12px]">
                        {["applied", "active", "completed", "dropped"].map((o) => (
                          <option key={o}>{o}</option>
                        ))}
                      </select>
                    </label>
                  ))}
              </div>
            </div>
          )}

          <div className="thin-scroll mt-5 overflow-x-auto rounded-[8px] border border-rule">
            <table className="w-full text-[11.5px]">
              <thead>
                <tr className="bg-paper-2 text-left text-muted">
                  {a.headers.slice(0, 10).map((h) => (
                    <th key={h} className="px-2 py-1.5 font-mono font-normal whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {a.sample.slice(0, 3).map((r, i) => (
                  <tr key={i} className="border-t border-rule">
                    {a.headers.slice(0, 10).map((h) => (
                      <td key={h} className="max-w-[160px] truncate px-2 py-1.5 whitespace-nowrap text-ink-2">
                        {String(r[h] ?? "")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-5 flex items-center gap-3">
            <button disabled={!!busy || needName} onClick={() => run(true)} className={btnClass("primary")}>
              {busy ?? "Check this file (nothing is saved yet)"} <ArrowRight size={14} />
            </button>
            {needName && <span className="text-[12px] text-bad">Pick the name column first.</span>}
          </div>
        </Panel>
      )}

      {(preview || done) && (
        <Panel pad={false}>
          <div className="border-b border-rule p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="eyebrow">{done ? "Imported" : "Preview — nothing saved yet"}</div>
                <h2 className="mt-1 font-display text-[22px]">
                  {fmt((preview ?? done)!.total)} rows → {fmt((preview ?? done)!.people)} people
                </h2>
              </div>
              {preview && (
                <div className="flex gap-2">
                  <button onClick={() => setPreview(null)} className={btnClass("secondary")}>
                    Back
                  </button>
                  <button disabled={!!busy} onClick={() => run(false)} className={btnClass("primary")}>
                    {busy ?? `Import ${fmt(preview.total - preview.counts.rejected - preview.counts.unchanged - preview.counts.duplicate_in_file)} rows`}
                  </button>
                </div>
              )}
              {done && (
                <div className="flex gap-2">
                  <Link href="/people" className={btnClass("secondary")}>
                    Open registry
                  </Link>
                  {done.counts.review > 0 && (
                    <Link href="/review" className={btnClass("saffron")}>
                      Review {done.counts.review} possible matches
                    </Link>
                  )}
                  <button onClick={reset} className={btnClass("primary")}>
                    <UploadSimple size={14} /> Upload another
                  </button>
                </div>
              )}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <FilterChip active={filter === "all"} onClick={() => setFilter("all")} label="All" n={(preview ?? done)!.total} />
              {Object.entries(OUTCOME).map(([k, o]) => {
                const n = (preview ?? done)!.counts[k] ?? 0;
                return n > 0 ? <FilterChip key={k} active={filter === k} onClick={() => setFilter(k)} label={o.label} n={n} title={o.hint} /> : null;
              })}
              {(preview ?? done)!.rows.some((r) => r.eligibility === "not_eligible") && <FilterChip active={filter === "ineligible"} onClick={() => setFilter("ineligible")} label="Not eligible" n={(preview ?? done)!.rows.filter((r) => r.eligibility === "not_eligible").length} />}
            </div>
            {Object.keys((preview ?? done)!.rejectReasons).length > 0 && (
              <ul className="mt-3 text-[12px] text-bad">
                {Object.entries((preview ?? done)!.rejectReasons).map(([k, n]) => (
                  <li key={k}>
                    {n} × {k}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="thin-scroll max-h-[520px] overflow-auto">
            <table className="w-full text-[12.5px]">
              <thead className="sticky top-0 bg-panel">
                <tr className="border-b border-rule-strong text-left bg-raised text-[12px] text-muted">
                  <th className="px-4 py-2 font-medium">Row</th>
                  <th className="px-3 py-2 font-medium">Name</th>
                  <th className="px-3 py-2 font-medium">Portal ID</th>
                  <th className="px-3 py-2 font-medium">Result</th>
                  <th className="px-3 py-2 font-medium">N1 ID</th>
                  <th className="px-3 py-2 font-medium">Notes</th>
                </tr>
              </thead>
              <tbody>
                {shown.slice((pageNo - 1) * sz, pageNo * sz).map((r) => {
                  const o = OUTCOME[r.outcome];
                  return (
                    <tr key={r.row} className="border-b border-rule align-top">
                      <td className="px-4 py-2 font-mono text-[11px] text-muted">{r.row}</td>
                      <td className="px-3 py-2 font-medium">{r.name || "—"}</td>
                      <td className="px-3 py-2 font-mono text-[11.5px] text-ink-2">{r.portalRecordId || "new applicant"}</td>
                      <td className="px-3 py-2">
                        <Chip tone={o.tone}>{o.label}</Chip>
                        {r.eligibility === "not_eligible" && (
                          <Chip tone="bad" className="ml-1">
                            Not eligible
                          </Chip>
                        )}
                        {r.score !== undefined && r.outcome !== "new" && <span className="ml-1.5 font-mono text-[10.5px] text-muted">{(r.score * 100).toFixed(1)}%</span>}
                      </td>
                      <td className="px-3 py-2">{r.n1Id ? <N1 id={r.n1Id} /> : preview && r.outcome === "new" ? <span className="text-[11.5px] text-muted">issued on import</span> : "—"}</td>
                      <td className="max-w-[360px] px-3 py-2 text-[12px] text-ink-2">
                        {r.reason}
                        {r.eligibilityFails?.map((f) => (
                          <div key={f} className="text-bad">
                            {f}
                          </div>
                        ))}
                        {r.warnings.map((w) => (
                          <div key={w} className="text-warn">
                            {w}
                          </div>
                        ))}
                        {r.matchedTo && r.outcome === "linked" && (
                          <span className="text-muted">
                            matched <N1 id={r.matchedTo} />
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule px-4 py-3 text-[13px] text-muted">
              <div className="flex items-center gap-2">
                <span>Show</span>
                <div className="inline-flex rounded-[8px] border border-rule p-0.5">
                  {[10, 50, 100].map((n) => (
                    <button key={n} type="button" onClick={() => { setSz(n); setPg(1); }} className={cx("rounded-[6px] px-2.5 py-0.5", n === sz ? "bg-ink text-white" : "text-ink-2 hover:bg-paper-2")}>{n}</button>
                  ))}
                </div>
              </div>
              <span className="tabular">{fmt(shown.length ? (pageNo - 1) * sz + 1 : 0)}–{fmt(Math.min(pageNo * sz, shown.length))} of {fmt(shown.length)}</span>
              <div className="flex gap-1">
                <button type="button" disabled={pageNo <= 1} onClick={() => setPg(pageNo - 1)} className={btnClass("secondary", "sm")}>Previous</button>
                <button type="button" disabled={pageNo * sz >= shown.length} onClick={() => setPg(pageNo + 1)} className={btnClass("secondary", "sm")}>Next</button>
              </div>
            </div>
          </div>
          {adapterId && program && preview && <div className="border-t border-rule bg-paper/50 px-5 py-2.5 text-[12px] text-muted"><ProgramChip code={program} /> · checked in {(preview.durationMs / 1000).toFixed(1)}s</div>}
        </Panel>
      )}
    </div>
  );
}

function FilterChip({ active, onClick, label, n, title }: { active: boolean; onClick: () => void; label: string; n: number; title?: string }) {
  return (
    <button title={title} onClick={onClick} className={cx("rounded-[6px] border px-2 py-0.5 text-[12px]", active ? "border-brand bg-brand text-white" : "border-rule text-ink-2 hover:bg-paper-2")}>
      {label} <span className="font-mono">{fmt(n)}</span>
    </button>
  );
}
