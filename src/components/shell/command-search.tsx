"use client";

import { Command } from "cmdk";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MagnifyingGlass, IdentificationCard, Stack, ArrowRight } from "@phosphor-icons/react";
import type { Hit } from "@/lib/search";
import { ProgramDot } from "@/components/ui/kit";
import { NAV } from "./nav";

const EXAMPLES = ["N1-…", "SAP-36012-000417", "SHK-24-…", "98480…", "Lakshmi Prasanna", "NSK-CEN-004-…"];

export function CommandSearch({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const seq = useRef(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement))) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (q.trim().length < 2) {
      setHits([]);
      return;
    }
    const my = ++seq.current;
    setLoading(true);
    const t = setTimeout(async () => {
      const r = await fetch(`/api/search?q=${encodeURIComponent(q)}`).then((r) => r.json());
      if (my === seq.current) {
        setHits(r.hits ?? []);
        setLoading(false);
      }
    }, 160);
    return () => clearTimeout(t);
  }, [q]);

  const go = (href: string) => {
    setOpen(false);
    setQ("");
    router.push(href);
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={"flex h-9 items-center gap-2 rounded-[10px] border border-rule px-3 text-left text-[13.5px] text-muted transition-colors hover:border-rule-strong " + (className ?? "")}
      >
        <MagnifyingGlass size={15} />
        <span className="flex-1 truncate">Search any ID or name</span>
        <kbd className="kbd">Ctrl K</kbd>
      </button>

      <Command.Dialog
        open={open}
        onOpenChange={setOpen}
        label="Search"
        shouldFilter={false}
        overlayClassName="fixed inset-0 z-40 bg-ink/25"
        contentClassName="fixed left-1/2 top-[12vh] z-50 w-[min(640px,92vw)] -translate-x-1/2 overflow-hidden rounded-[14px] border border-rule bg-white shadow-lift"
      >
        <div className="flex items-center gap-2 border-b border-rule px-4">
          <MagnifyingGlass size={16} className="text-muted" />
          <Command.Input value={q} onValueChange={setQ} placeholder="N1 ID, old portal ID, enrolment no., batch, phone, email or name" className="h-12 flex-1 bg-transparent text-[14px] outline-none placeholder:text-faint" />
          {loading && <span className="eyebrow">searching</span>}
        </div>
        <Command.List className="thin-scroll max-h-[56vh] overflow-y-auto p-2 [&_[cmdk-group-heading]]:eyebrow [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5">
          {q.trim().length < 2 && (
            <>
              <div className="px-2 pt-1 pb-3 text-[12px] text-muted">
                Old IDs from every portal still work. Try{" "}
                {EXAMPLES.map((x, i) => (
                  <span key={x}>
                    <code className="n1 rounded bg-paper-2 px-1 text-ink-2">{x}</code>
                    {i < EXAMPLES.length - 1 ? " " : ""}
                  </span>
                ))}
              </div>
              <Command.Group heading="Go to">
                {NAV.map((n) => (
                  <Item key={n.href} onSelect={() => go(n.href)}>
                    <n.icon size={15} className="text-muted" />
                    <span className="flex-1">{n.label}</span>
                    <ArrowRight size={12} className="text-faint" />
                  </Item>
                ))}
              </Command.Group>
            </>
          )}
          {q.trim().length >= 2 && !loading && hits.length === 0 && (
            <Command.Empty className="px-3 py-8 text-center text-[13px] text-muted">
              Nothing matches <b className="text-ink">{q}</b>. If it looks like an N1 ID, check the last character — it is a checksum, so a typo won&apos;t silently open the wrong person.
            </Command.Empty>
          )}
          {hits.some((h) => h.type === "person") && (
            <Command.Group heading="People">
              {hits
                .filter((h) => h.type === "person")
                .map((h) =>
                  h.type === "person" ? (
                    <Item key={h.n1Id} value={h.n1Id} onSelect={() => go(`/people/${h.n1Id}`)}>
                      <IdentificationCard size={16} className="text-muted" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate font-medium text-ink">{h.name}</span>
                          <span className="flex gap-0.5">
                            {h.programs.map((p) => (
                              <ProgramDot key={p} code={p} size={7} />
                            ))}
                          </span>
                        </span>
                        <span className="block truncate text-[11.5px] text-muted">
                          {[h.gender, h.dob?.slice(0, 4), h.district].filter(Boolean).join(" · ")} — matched on {h.matchedOn}
                        </span>
                      </span>
                      <span className="n1 text-[11.5px] text-ink-2">{h.n1Id}</span>
                    </Item>
                  ) : null,
                )}
            </Command.Group>
          )}
          {hits.some((h) => h.type === "batch") && (
            <Command.Group heading="Batches">
              {hits.map((h) =>
                h.type === "batch" ? (
                  <Item key={h.id} value={h.id} onSelect={() => go(`/stats/batches/${h.id}`)}>
                    <Stack size={16} className="text-muted" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{h.course}</span>
                      <span className="block truncate text-[11.5px] text-muted">
                        {h.site} · starts {h.startDate}
                      </span>
                    </span>
                    <span className="n1 text-[11.5px] text-ink-2">{h.id}</span>
                  </Item>
                ) : null,
              )}
            </Command.Group>
          )}
        </Command.List>
      </Command.Dialog>
    </>
  );
}

function Item({ children, onSelect, value }: { children: React.ReactNode; onSelect: () => void; value?: string }) {
  return (
    <Command.Item
      value={value}
      onSelect={onSelect}
      className="flex cursor-pointer items-center gap-3 rounded-[7px] px-2.5 py-2 text-[13px] data-[selected=true]:bg-paper-2"
    >
      {children}
    </Command.Item>
  );
}
