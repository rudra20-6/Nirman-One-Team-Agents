"use client";

import Link from "next/link";
import { UserPlus, UploadSimple, EnvelopeSimple, GitMerge, Megaphone, IdentificationCard } from "@phosphor-icons/react";
import type { LiveEvent, LiveKind } from "@/lib/live";
import { cx, ProgramDot } from "@/components/ui/kit";
import { useLive } from "./live";

const ICON: Record<LiveKind, typeof UserPlus> = { signup: UserPlus, import: UploadSimple, message: EnvelopeSimple, merge: GitMerge, outreach: Megaphone, record: IdentificationCard };

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function ActivityFeed({ initial, dark = false }: { initial: LiveEvent[]; dark?: boolean }) {
  const { events, connected } = useLive();
  const seen = new Set<string>();
  const all = [...events, ...initial].filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true))).slice(0, 18);
  return (
    <div>
      <div className={cx("mb-4 flex items-center gap-2 text-[13px]", dark ? "text-white/65" : "text-muted")}>
        <span className={`h-1.5 w-1.5 rounded-full ${connected ? "pulse bg-sig-peach" : "bg-faint"}`} />
        {connected ? "Listening for sign-ups, uploads and messages" : "Reconnecting…"}
      </div>
      {all.length === 0 && <p className={cx("text-[14px]", dark ? "text-white/70" : "text-muted")}>Nothing yet. Open the public portal (/join) in another tab and register someone.</p>}
      <ol className={cx("relative ml-2.5 space-y-0 border-l pl-5", dark ? "border-white/15" : "border-rule")}>
        {all.map((e) => {
          const I = ICON[e.kind] ?? IdentificationCard;
          const fresh = events.some((x) => x.id === e.id);
          return (
            <li key={e.id} className={`relative pb-4 ${fresh ? "feed-in" : ""}`}>
              <span
                className={cx(
                  "absolute top-0.5 -left-[31px] grid h-[20px] w-[20px] place-items-center rounded-full",
                  fresh ? "bg-sig-peach text-ink" : dark ? "bg-white/15 text-white/80" : "bg-paper-2 text-muted",
                )}
              >
                <I size={11} weight="bold" />
              </span>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className={cx("text-[14px] leading-snug", dark ? "text-white" : "text-ink")}>
                    {e.n1Id ? (
                      <Link href={`/people/${e.n1Id}`} className="hover:underline">
                        {e.title}
                      </Link>
                    ) : (
                      e.title
                    )}
                  </div>
                  {e.detail && <div className={cx("mt-0.5 text-[12.5px] leading-snug", dark ? "text-white/60" : "text-muted")}>{e.detail}</div>}
                </div>
                <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                  {e.program && <ProgramDot code={e.program} size={7} />}
                  <span suppressHydrationWarning className={cx("font-mono text-[11px]", dark ? "text-white/50" : "text-faint")}>
                    {ago(e.at)}
                  </span>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
