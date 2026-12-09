"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Phone, EnvelopeSimple, UsersThree, ChatText, Check, DownloadSimple } from "@phosphor-icons/react";
import { RULE_BY_ID } from "@/lib/outreach-rules";
import { Composer } from "@/components/messaging/composer";
import { OutreachStatusMenu } from "./status-menu";
import { N1, btnClass, cx, fmt, StatusPill } from "@/components/ui/kit";

export interface OutreachItem {
  id: number;
  n1_id: string;
  rule_id: string;
  kind: string;
  reason: string;
  priority: number;
  status: string;
  suggested_batch_id: string | null;
  last_contacted_at: string | null;
  owner_program: string;
  full_name: string;
  gender: string | null;
  dob: string | null;
  district: string | null;
  has_phone: boolean;
  has_email: boolean;
  has_guardian: boolean;
  batch_course: string | null;
  batch_start: string | null;
  seats_left: number | null;
}

const PRIO = { 1: { label: "High", cls: "bg-saffron" }, 2: { label: "Medium", cls: "bg-[#e8b98d]" }, 3: { label: "Low", cls: "bg-rule-strong" } } as Record<number, { label: string; cls: string }>;

function age(dob: string | null) {
  if (!dob) return null;
  const d = new Date(dob + "T00:00:00Z");
  const t = new Date();
  let a = t.getUTCFullYear() - d.getUTCFullYear();
  if (t.getUTCMonth() < d.getUTCMonth() || (t.getUTCMonth() === d.getUTCMonth() && t.getUTCDate() < d.getUTCDate())) a--;
  return a;
}

export function OutreachTable({ items, allIds, total, canEdit }: { items: OutreachItem[]; allIds: number[]; total: number; canEdit: boolean }) {
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [allMatching, setAllMatching] = useState(false);
  const router = useRouter();
  const pageIds = items.map((i) => i.id);
  const pageAll = pageIds.every((id) => sel.has(id));
  const chosen = useMemo(() => (allMatching ? allIds : [...sel]), [allMatching, allIds, sel]);
  const ruleOfSelection = useMemo(() => {
    const r = new Set(items.filter((i) => chosen.includes(i.id)).map((i) => i.rule_id));
    return r.size === 1 ? [...r][0] : null;
  }, [items, chosen]);

  const toggle = (id: number) => {
    setAllMatching(false);
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  };

  const bulkStatus = async (status: string) => {
    await Promise.all(chosen.map((id) => fetch(`/api/outreach/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status }) })));
    toast.success(`${chosen.length} marked ${status.replace("_", " ")}`);
    setSel(new Set());
    setAllMatching(false);
    router.refresh();
  };

  const exportCsv = () => {
    const rows = items.filter((i) => chosen.includes(i.id));
    const head = ["n1_id", "name", "rule", "reason", "priority", "status", "suggested_batch"];
    const csv = [head.join(","), ...rows.map((r) => [r.n1_id, r.full_name, r.rule_id, r.reason, r.priority, r.status, r.suggested_batch_id ?? ""].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "reach-out.csv";
    a.click();
  };

  return (
    <div>
      {chosen.length > 0 && canEdit && (
        <div className="sticky top-14 z-10 flex flex-wrap items-center gap-2 border-b border-rule bg-brand-soft px-4 py-2.5 text-[12.5px]">
          <b className="font-medium">{fmt(chosen.length)} selected</b>
          {!allMatching && pageAll && total > items.length && (
            <button onClick={() => setAllMatching(true)} className="text-brand underline underline-offset-2">
              Select all {fmt(Math.min(total, allIds.length))} matching
            </button>
          )}
          {allMatching && total > allIds.length && <span className="text-muted">(first {fmt(allIds.length)} by priority)</span>}
          <span className="ml-auto flex flex-wrap gap-2">
            <Composer
              label={chosen.length === 1 ? "1 person" : `${fmt(chosen.length)} people`}
              outreachIds={chosen}
              ruleId={ruleOfSelection}
              defaultChannel="sms"
              onSent={() => {
                setSel(new Set());
                setAllMatching(false);
              }}
              trigger={
                <button className={btnClass("primary", "sm")}>
                  <ChatText size={13} /> Message
                </button>
              }
            />
            <button className={btnClass("secondary", "sm")} onClick={() => bulkStatus("contacted")}>
              <Check size={13} /> Mark contacted
            </button>
            <button className={btnClass("secondary", "sm")} onClick={() => bulkStatus("dismissed")}>
              Dismiss
            </button>
            <button className={btnClass("ghost", "sm")} onClick={exportCsv} disabled={allMatching}>
              <DownloadSimple size={13} /> CSV
            </button>
          </span>
        </div>
      )}
      <div className="thin-scroll overflow-x-auto">
        <table className="w-full border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-rule-strong bg-raised text-[12px] text-muted">
              {canEdit && (
                <th className="w-9 py-2 pl-4">
                  <input
                    type="checkbox"
                    aria-label="Select page"
                    className="accent-brand"
                    checked={pageAll}
                    onChange={() => {
                      setAllMatching(false);
                      setSel((s) => {
                        const n = new Set(s);
                        if (pageAll) pageIds.forEach((id) => n.delete(id));
                        else pageIds.forEach((id) => n.add(id));
                        return n;
                      });
                    }}
                  />
                </th>
              )}
              <th className="px-3 py-2 font-medium">Person</th>
              <th className="px-3 py-2 font-medium">Why</th>
              <th className="px-3 py-2 font-medium">Suggested batch</th>
              <th className="px-3 py-2 font-medium">Reach by</th>
              <th className="px-3 py-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => {
              const a = age(i.dob);
              const checked = allMatching || sel.has(i.id);
              return (
                <tr key={i.id} className={cx("border-b border-rule align-top", checked ? "bg-brand-soft/50" : "hover:bg-paper/60")}>
                  {canEdit && (
                    <td className="py-3 pl-4">
                      <input type="checkbox" aria-label={`Select ${i.full_name}`} className="accent-brand" checked={checked} onChange={() => toggle(i.id)} />
                    </td>
                  )}
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <span title={`${PRIO[i.priority]?.label} priority`} className={cx("h-2 w-2 shrink-0 rounded-full", PRIO[i.priority]?.cls)} />
                      <Link href={`/people/${i.n1_id}`} className="font-medium hover:underline">
                        {i.full_name}
                      </Link>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 pl-4 text-[11.5px] text-muted">
                      <N1 id={i.n1_id} className="!text-[10.5px]" />
                      {[i.gender, a !== null ? `${a}y` : null].filter(Boolean).join(" · ")}
                    </div>
                  </td>
                  <td className="max-w-[440px] px-3 py-3">
                    <div className="text-[11px] font-medium text-ink-2">{RULE_BY_ID[i.rule_id]?.title ?? i.rule_id}</div>
                    <div className="mt-0.5 text-[12.5px] leading-snug text-ink">{i.reason}</div>
                  </td>
                  <td className="px-3 py-3 text-[12px]">
                    {i.suggested_batch_id ? (
                      <>
                        <div className="text-ink">{i.batch_course}</div>
                        <div className="font-mono text-[10.5px] text-muted">
                          {i.suggested_batch_id} · from {i.batch_start}
                        </div>
                        {i.seats_left !== null && <div className={cx("text-[11px]", i.seats_left <= 3 ? "text-warn" : "text-good")}>{i.seats_left} seats left</div>}
                      </>
                    ) : (
                      <span className="text-faint">—</span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <span className="flex items-center gap-1.5 text-muted">
                      <Phone size={15} weight={i.has_phone ? "fill" : "regular"} className={i.has_phone ? "text-ink-2" : "text-faint"} aria-label={i.has_phone ? "Has mobile" : "No mobile"} />
                      <EnvelopeSimple size={15} weight={i.has_email ? "fill" : "regular"} className={i.has_email ? "text-ink-2" : "text-faint"} aria-label={i.has_email ? "Has email" : "No email"} />
                      {i.has_guardian && <UsersThree size={15} className="text-ink-2" aria-label="Guardian phone" />}
                    </span>
                    {i.last_contacted_at && <div className="mt-1 text-[10.5px] text-muted">last {new Date(i.last_contacted_at).toLocaleDateString("en-IN")}</div>}
                  </td>
                  <td className="px-3 py-3">{canEdit ? <OutreachStatusMenu id={i.id} status={i.status} /> : <StatusPill status={i.status} />}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
