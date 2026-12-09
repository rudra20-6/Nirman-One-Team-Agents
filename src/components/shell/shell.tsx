"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { SignOut, ArrowSquareOut, CaretDown } from "@phosphor-icons/react";
import { authClient } from "@/lib/auth-client";
import { cx, ProgramDot } from "@/components/ui/kit";
import { NAV } from "./nav";
import { CommandSearch } from "./command-search";
import { LiveProvider, useLive } from "./live";

export interface ShellStaff {
  name: string;
  email: string;
  role: string;
  program: string | null;
  programName: string | null;
}

const ROLE_LABEL: Record<string, string> = { admin: "Admin", manager: "Program manager", steward: "Data steward", viewer: "Funder (aggregates)" };
const SPRING = { type: "spring", bounce: 0, visualDuration: 0.3 } as const;

export function Shell({ staff, counts, children }: { staff: ShellStaff; counts: { outreach: number; review: number }; children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <LiveProvider>
        <div className="flex min-h-screen flex-col">
          <TopBar staff={staff} counts={counts} />
          <main className="band min-w-0 flex-1 pb-24">{children}</main>
        </div>
      </LiveProvider>
    </MotionConfig>
  );
}

/** The wordmark: an ink N on a cream key with a peach dot, name set in regular weight. */
function Wordmark() {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="Nirmaan One home">
      <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden>
        <rect width="32" height="32" rx="9" fill="#181d26" />
        <path d="M10.5 23V9l11 14V9" stroke="#f5e9d4" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <circle cx="23.5" cy="8.8" r="2.3" fill="#fcab79" />
      </svg>
      <span className="text-[19px] tracking-[-0.01em] text-ink">Nirmaan One</span>
    </Link>
  );
}

function TopBar({ staff, counts }: { staff: ShellStaff; counts: { outreach: number; review: number } }) {
  const path = usePathname();
  const items = NAV.filter((n) => !n.roles || n.roles.includes(staff.role));
  const active = items.find((n) => (n.href === "/" ? path === "/" : path.startsWith(n.href)))?.href ?? null;
  return (
    <header className="sticky top-0 z-30 border-b border-rule bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-4 px-6 lg:px-8">
        <Wordmark />
        <nav className="no-scrollbar flex h-full min-w-0 flex-1 items-center gap-0 overflow-x-auto" aria-label="Main">
          {items.map((n) => {
            const badge = n.badge ? counts[n.badge] : 0;
            return (
              <Link key={n.href} href={n.href} className={cx("relative flex h-full items-center gap-1.5 px-2.5 text-[14px] whitespace-nowrap transition-colors", active === n.href ? "text-ink" : "text-muted hover:text-ink")}>
                {n.short}
                {badge > 0 && <span className="rounded-full bg-sig-peach px-1.5 text-[11px] leading-[18px] font-medium text-ink tabular">{badge > 999 ? `${Math.floor(badge / 1000)}k` : badge}</span>}
                {active === n.href && <motion.span layoutId="nav-bar" className="absolute inset-x-2.5 bottom-0 h-[2px] rounded-full bg-ink" transition={SPRING} />}
              </Link>
            );
          })}
        </nav>
        <div className="flex shrink-0 items-center gap-2.5">
          <CommandSearch className="hidden w-44 min-[1500px]:w-56 xl:flex" />
          <LiveIndicator />
          <SessionMenu staff={staff} />
        </div>
      </div>
    </header>
  );
}

function SessionMenu({ staff }: { staff: ShellStaff }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="flex h-9 items-center gap-2 rounded-[10px] border border-rule px-2.5 text-[14px] text-ink transition-colors hover:border-rule-strong">
        <span className="grid h-6 w-6 place-items-center rounded-full bg-sig-peach text-[11px] font-medium text-ink">{staff.name.slice(0, 1)}</span>
        <span className="hidden max-w-[110px] truncate md:inline">{staff.name.split(" ")[0]}</span>
        <CaretDown size={12} className={cx("text-muted transition-transform", open && "rotate-180")} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4, transition: { duration: 0.12 } }}
            transition={SPRING}
            className="absolute top-[calc(100%+8px)] right-0 z-50 w-72 rounded-[12px] border border-rule bg-white p-4 shadow-lift"
          >
            <div className="text-[15px] font-medium text-ink">{staff.name}</div>
            <div className="text-[13px] text-muted">{staff.email}</div>
            <div className="mt-3 flex items-center gap-1.5 text-[13px] text-ink-2">
              {staff.program && <ProgramDot code={staff.program} size={8} />}
              {staff.programName ? `${staff.programName} · ` : ""}
              {ROLE_LABEL[staff.role] ?? staff.role}
            </div>
            <p className="mt-2 text-[12px] leading-snug text-muted">{staff.role === "viewer" ? "Personal data is hidden for this role; you see counts and rates." : "Personal data is visible for this role. Every view of a profile and every export is logged."}</p>
            <div className="mt-3 space-y-1 border-t border-rule pt-3">
              <Link href="/join" target="_blank" className="flex items-center gap-1.5 text-[13px] text-ink-2 hover:text-ink">
                Public sign-up portal <ArrowSquareOut size={12} />
              </Link>
              <button
                onClick={async () => {
                  await authClient.signOut();
                  router.replace("/login");
                  router.refresh();
                }}
                className="flex items-center gap-1.5 text-[13px] text-ink-2 hover:text-ink"
              >
                <SignOut size={13} /> Sign out
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function LiveIndicator() {
  const { connected, unseen, markSeen } = useLive();
  return (
    <Link href="/#activity" onClick={markSeen} className="flex h-9 items-center gap-2 rounded-full border border-rule px-3 text-[13px] text-ink-2 transition-colors hover:border-rule-strong">
      <span className={cx("h-2 w-2 rounded-full", connected ? "pulse bg-saffron" : "bg-faint")} />
      {connected ? "Live" : "Offline"}
      {unseen > 0 && <span className="rounded-full bg-saffron px-1.5 text-[11px] leading-[18px] text-white">{unseen} new</span>}
    </Link>
  );
}
