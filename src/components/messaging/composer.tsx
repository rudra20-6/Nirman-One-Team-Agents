"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Dialog } from "radix-ui";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { EnvelopeSimple, ChatText, X, Eye, PaperPlaneTilt } from "@phosphor-icons/react";
import { TEMPLATES, VARIABLES, templateFor, type Channel } from "@/lib/templates";
import { btnClass, cx } from "@/components/ui/kit";

interface Preview {
  sent: number;
  logged: number;
  failed: number;
  skipped: { n1Id: string; name: string; why: string }[];
  previews: { n1Id: string; to: string; subject?: string; body: string }[];
}

export function Composer({
  trigger,
  n1Ids,
  outreachIds,
  ruleId,
  label,
  defaultChannel = "sms",
  onSent,
}: {
  trigger: ReactNode;
  n1Ids?: string[];
  outreachIds?: number[];
  ruleId?: string | null;
  label: string;
  defaultChannel?: Channel;
  onSent?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [channel, setChannel] = useState<Channel>(defaultChannel);
  const [tplId, setTplId] = useState(templateFor(ruleId ?? null).id);
  const tpl = TEMPLATES.find((t) => t.id === tplId)!;
  const [subject, setSubject] = useState(tpl.subject);
  const [body, setBody] = useState(defaultChannel === "sms" ? tpl.sms : tpl.email);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const router = useRouter();

  useEffect(() => {
    setSubject(tpl.subject);
    setBody(channel === "sms" ? tpl.sms : tpl.email);
    setPreview(null);
  }, [tplId, channel, tpl]);

  const call = async (dryRun: boolean) => {
    setBusy(true);
    const r = await fetch("/api/messages", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ channel, subject, body, n1Ids, outreachIds, dryRun }) });
    const j = await r.json();
    setBusy(false);
    if (!r.ok) {
      toast.error(j.error ?? "Could not send");
      return null;
    }
    return j as Preview;
  };

  const insert = (v: string) => {
    const el = area.current;
    const token = `{{${v}}}`;
    if (!el) return setBody((b) => b + token);
    const [s, e] = [el.selectionStart, el.selectionEnd];
    setBody((b) => b.slice(0, s) + token + b.slice(e));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + token.length, s + token.length);
    });
  };

  const count = (outreachIds?.length ?? 0) + (n1Ids?.length ?? 0);
  const smsLen = body.replace(/\{\{[a-z0-9_]+\}\}/g, "xxxxxxxxxx").length;

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/30" />
        <Dialog.Content className="fixed top-[6vh] left-1/2 z-50 flex max-h-[88vh] w-[min(760px,94vw)] -translate-x-1/2 flex-col overflow-hidden rounded-[12px] border border-rule-strong bg-panel shadow-[0_30px_60px_-20px_rgba(26,25,21,0.45)]">
          <div className="flex items-center justify-between border-b border-rule px-5 py-3.5">
            <div>
              <Dialog.Title className="font-display text-[19px]">Message {label}</Dialog.Title>
              <Dialog.Description className="text-[12px] text-muted">
                Variables are filled in per person. Under-18s are reached on the guardian&apos;s phone; people who withdrew consent are skipped.
              </Dialog.Description>
            </div>
            <Dialog.Close className={btnClass("ghost", "sm")}>
              <X size={14} />
            </Dialog.Close>
          </div>

          <div className="thin-scroll flex-1 space-y-4 overflow-y-auto px-5 py-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex rounded-[8px] border border-rule-strong p-0.5">
                {(["sms", "email"] as Channel[]).map((c) => (
                  <button
                    key={c}
                    onClick={() => setChannel(c)}
                    className={cx("flex items-center gap-1.5 rounded-[6px] px-3 py-1 text-[12.5px]", channel === c ? "bg-brand text-white" : "text-ink-2 hover:bg-paper-2")}
                  >
                    {c === "sms" ? <ChatText size={14} /> : <EnvelopeSimple size={14} />}
                    {c === "sms" ? "SMS" : "Email"}
                  </button>
                ))}
              </div>
              <select value={tplId} onChange={(e) => setTplId(e.target.value)} className="h-8 rounded-[7px] border border-rule-strong bg-panel px-2 text-[13px]">
                {TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            {channel === "email" && (
              <label className="block">
                <span className="eyebrow">Subject</span>
                <input value={subject} onChange={(e) => setSubject(e.target.value)} className="mt-1 h-9 w-full rounded-[7px] border border-rule-strong bg-panel px-3 text-[13px] outline-none focus:border-brand" />
              </label>
            )}
            <label className="block">
              <span className="flex items-baseline justify-between">
                <span className="eyebrow">Message</span>
                {channel === "sms" && <span className={cx("font-mono text-[11px]", smsLen > 160 ? "text-warn" : "text-muted")}>~{smsLen} chars · {Math.ceil(smsLen / 153) || 1} SMS</span>}
              </span>
              <textarea
                ref={area}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={channel === "sms" ? 4 : 10}
                className="mt-1 w-full rounded-[7px] border border-rule-strong bg-panel px-3 py-2 font-mono text-[12.5px] leading-relaxed outline-none focus:border-brand"
              />
            </label>
            <div className="flex flex-wrap gap-1">
              {VARIABLES.map((v) => (
                <button key={v} onClick={() => insert(v)} className="rounded-[4px] border border-rule bg-paper px-1.5 py-[1px] font-mono text-[11px] text-ink-2 hover:border-brand">
                  {`{{${v}}}`}
                </button>
              ))}
            </div>

            {preview && (
              <div className="rounded-[9px] border border-rule bg-paper/60 p-3.5">
                <div className="eyebrow mb-2">Preview · as each person will receive it</div>
                <ul className="space-y-2.5">
                  {preview.previews.slice(0, 3).map((p) => (
                    <li key={p.n1Id} className="rounded-[7px] border border-rule bg-panel p-2.5">
                      <div className="mb-1 font-mono text-[11px] text-muted">
                        to {p.to} · {p.n1Id}
                      </div>
                      {p.subject && <div className="mb-1 text-[13px] font-medium">{p.subject}</div>}
                      <div className="text-[12.5px] whitespace-pre-wrap text-ink-2">{p.body}</div>
                    </li>
                  ))}
                </ul>
                {preview.skipped.length > 0 && (
                  <div className="mt-2.5 text-[12px] text-warn">
                    {preview.skipped.length} will be skipped: {summarise(preview.skipped.map((s) => s.why))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-rule bg-paper/50 px-5 py-3">
            <span className="text-[12px] text-muted">
              {count} recipient{count === 1 ? "" : "s"}
            </span>
            <div className="flex gap-2">
              <button disabled={busy} onClick={async () => setPreview(await call(true))} className={btnClass("secondary")}>
                <Eye size={14} /> Preview
              </button>
              <button
                disabled={busy || !body.trim()}
                onClick={async () => {
                  const r = await call(false);
                  if (!r) return;
                  toast.success(`${r.sent + r.logged} message${r.sent + r.logged === 1 ? "" : "s"} ${r.sent ? "sent" : "queued in the outbox"}`, {
                    description: r.skipped.length ? `${r.skipped.length} skipped: ${summarise(r.skipped.map((s) => s.why))}` : undefined,
                  });
                  setOpen(false);
                  onSent?.();
                  router.refresh();
                }}
                className={btnClass("primary")}
              >
                <PaperPlaneTilt size={14} /> Send {channel === "sms" ? "SMS" : "email"}
              </button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function summarise(xs: string[]) {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m].map(([k, v]) => `${v} ${k}`).join(", ");
}
