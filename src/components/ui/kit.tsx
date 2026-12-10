import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { PROGRAM_BY_CODE, type ProgramCode } from "@/lib/programs";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

/** The hero of every screen: white canvas, small gray label, a large regular-weight headline, then the button pair. */
export function PageHeader({ eyebrow, title, lede, actions }: { eyebrow?: string; title: ReactNode; lede?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="settle mb-10 flex flex-wrap items-end justify-between gap-6 pt-6">
      <div className="min-w-0 max-w-[72ch]">
        {eyebrow && <div className="eyebrow mb-3">{eyebrow}</div>}
        <h1 className="text-[2.5rem] leading-[1.1] text-ink">{title}</h1>
        {lede && <p className="mt-4 max-w-[64ch] text-[15px] leading-relaxed text-ink-2">{lede}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </header>
  );
}

export function Panel({ children, className, pad = true }: { children: ReactNode; className?: string; pad?: boolean }) {
  return <section className={cx("rounded-[10px] border border-rule bg-white", pad && "p-6", className)}>{children}</section>;
}

export function PanelTitle({ children, note, right }: { children: ReactNode; note?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-5 flex items-start justify-between gap-3">
      <div>
        <h2 className="text-[1.25rem] leading-tight text-ink">{children}</h2>
        {note && <p className="mt-1 text-[13px] text-muted">{note}</p>}
      </div>
      {right}
    </div>
  );
}

/** Brand voltage: a full signature card. One or two per screen, never a small accent. */
export type Sig = "coral" | "forest" | "dark" | "cream" | "peach" | "mint" | "yellow" | "mustard" | "gray" | "soft";
const SIG: Record<Sig, string> = {
  coral: "bg-sig-coral text-white",
  forest: "bg-sig-forest text-white",
  dark: "bg-sig-dark text-white",
  cream: "bg-sig-cream text-ink",
  peach: "bg-sig-peach text-ink",
  mint: "bg-sig-mint text-ink",
  yellow: "bg-sig-yellow text-ink",
  mustard: "bg-sig-mustard text-ink",
  gray: "bg-sig-gray text-ink",
  soft: "bg-raised text-ink",
};
export function SigCard({ tone, className, children }: { tone: Sig; className?: string; children: ReactNode }) {
  return <div className={cx("relative overflow-hidden rounded-[12px]", SIG[tone], className)}>{children}</div>;
}

export function Stat({ label, value, sub, accent }: { label: string; value: ReactNode; sub?: ReactNode; accent?: string }) {
  return (
    <div className="relative min-w-0">
      <div className="text-[13px] font-medium text-muted">{label}</div>
      <div className="mt-2 font-display text-[2.5rem] leading-none tabular" style={accent ? { color: accent } : undefined}>
        {value}
      </div>
      {sub && <div className="mt-2 text-[13px] text-muted">{sub}</div>}
    </div>
  );
}

type Tone = "neutral" | "good" | "warn" | "bad" | "info" | "brand" | "saffron";
const TONE: Record<Tone, string> = {
  neutral: "bg-paper-2 text-ink-2",
  good: "bg-good-soft text-good",
  warn: "bg-warn-soft text-warn",
  bad: "bg-bad-soft text-bad",
  info: "bg-info-soft text-info",
  brand: "bg-paper-2 text-ink",
  saffron: "bg-saffron-soft text-saffron",
};

export function Chip({ children, tone = "neutral", className, icon }: { children: ReactNode; tone?: Tone; className?: string; icon?: ReactNode }) {
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-medium whitespace-nowrap", TONE[tone], className)}>
      {icon}
      {children}
    </span>
  );
}

export function ProgramDot({ code, size = 8, color }: { code: string; size?: number; color?: string }) {
  const p = PROGRAM_BY_CODE[code as ProgramCode];
  return <span className="inline-block shrink-0 rounded-[2px]" style={{ width: size, height: size, background: color ?? p?.color ?? "#999" }} />;
}

export function ProgramChip({ code, label, color }: { code: string; label?: string; color?: string }) {
  const p = PROGRAM_BY_CODE[code as ProgramCode];
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-white px-2 py-0.5 text-[12px] font-medium whitespace-nowrap text-ink-2">
      <ProgramDot code={code} color={color} />
      {label ?? p?.shortName ?? code}
    </span>
  );
}

const STATUS_TONE: Record<string, Tone> = {
  active: "info",
  applied: "neutral",
  completed: "good",
  placed: "good",
  dropped: "bad",
  left_job: "warn",
  open: "saffron",
  contacted: "info",
  enrolled: "good",
  not_interested: "neutral",
  unreachable: "warn",
  closed: "neutral",
  dismissed: "neutral",
  eligible: "good",
  not_eligible: "bad",
  needs_info: "warn",
  sent: "good",
  logged: "info",
  failed: "bad",
};
const STATUS_LABEL: Record<string, string> = {
  active: "Active",
  applied: "Applied",
  completed: "Completed",
  placed: "Placed",
  dropped: "Dropped out",
  left_job: "Left job",
  open: "To contact",
  contacted: "Contacted",
  enrolled: "Enrolled",
  not_interested: "Not interested",
  unreachable: "Unreachable",
  closed: "Closed",
  dismissed: "Dismissed",
  eligible: "Eligible",
  not_eligible: "Not eligible",
  needs_info: "Needs info",
  sent: "Sent",
  logged: "In outbox",
  failed: "Failed",
};
const STATUS_GLYPH: Partial<Record<Tone, string>> = { good: "●", bad: "■", warn: "▲", info: "◆", saffron: "◉", neutral: "○" };

export function StatusPill({ status, label }: { status: string; label?: string }) {
  const tone = STATUS_TONE[status] ?? "neutral";
  return (
    <Chip tone={tone} icon={<span aria-hidden className="text-[8px] leading-none">{STATUS_GLYPH[tone]}</span>}>
      {label ?? STATUS_LABEL[status] ?? status}
    </Chip>
  );
}

export function N1({ id, href = true, className }: { id: string; href?: boolean; className?: string }) {
  const inner = <span className={cx("n1 rounded-[5px] bg-paper-2 px-1.5 py-[1px] text-[12px] text-ink", className)}>{id}</span>;
  return href ? (
    <Link href={`/people/${id}`} className="decoration-ink underline-offset-2 hover:underline">
      {inner}
    </Link>
  ) : (
    inner
  );
}

/** The signature pair: near-black primary, white outlined secondary. */
const BTN = {
  primary: "bg-brand text-white border-brand hover:bg-[#0d1218] shadow-[0_1px_2px_rgba(24,29,38,0.25),0_6px_16px_-8px_rgba(27,97,201,0.4)]",
  secondary: "bg-white text-ink border-rule-strong hover:border-ink/40 active:bg-raised",
  ghost: "bg-transparent text-ink-2 border-transparent hover:bg-paper-2",
  danger: "bg-bad text-white border-bad hover:opacity-90",
  saffron: "bg-saffron text-white border-saffron hover:opacity-90",
};
export type BtnVariant = keyof typeof BTN;

export function btnClass(variant: BtnVariant = "secondary", size: "sm" | "md" = "md") {
  return cx(
    "inline-flex cursor-pointer items-center justify-center gap-1.5 border font-medium transition-[background-color,border-color,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 whitespace-nowrap",
    size === "sm" ? "h-8 rounded-md px-3 text-[13px]" : "h-10 rounded-[10px] px-4 text-[14px]",
    BTN[variant],
  );
}

export function Button({ variant = "secondary", size = "md", className, ...rest }: ComponentProps<"button"> & { variant?: BtnVariant; size?: "sm" | "md" }) {
  return <button className={cx(btnClass(variant, size), className)} {...rest} />;
}

export function LinkButton({ variant = "secondary", size = "md", className, ...rest }: ComponentProps<typeof Link> & { variant?: BtnVariant; size?: "sm" | "md" }) {
  return <Link className={cx(btnClass(variant, size), className)} {...rest} />;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1.5 rounded-[12px] px-6 py-14 text-center">
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-[10px] bg-sig-cream text-[22px]">○</div>
      <div className="text-[1.25rem] text-ink">{title}</div>
      {children && <div className="max-w-md text-[14px] text-muted">{children}</div>}
    </div>
  );
}

export function KV({ items, cols = 2 }: { items: [string, ReactNode][]; cols?: number }) {
  return (
    <dl className="grid gap-x-8" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0 border-b border-rule py-2.5">
          <dt className="text-[12.5px] text-muted">{k}</dt>
          <dd className="mt-0.5 truncate text-[14px] font-medium text-ink">{v || <span className="font-normal text-faint">—</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx("thin-scroll overflow-x-auto", className)}>
      <table className="w-full border-collapse text-left text-[14px] [&_td]:border-b [&_td]:border-rule [&_td]:px-3 [&_td]:py-2.5 [&_td]:align-top [&_th]:border-b [&_th]:border-rule [&_th]:bg-raised [&_th]:px-3 [&_th]:py-2 [&_th]:text-[12px] [&_th]:font-medium [&_th]:text-muted [&_tbody_tr:hover]:bg-raised">
        {children}
      </table>
    </div>
  );
}

/** Underline tabs: a hairline rail with an ink bar under the active tab. */
export function TabLinks({ tabs, value }: { tabs: { id: string; label: ReactNode; href: string }[]; value: string }) {
  return (
    <div role="tablist" className="mb-8 flex flex-wrap gap-6 border-b border-rule">
      {tabs.map((t) => (
        <Link key={t.id} role="tab" aria-selected={value === t.id} href={t.href} className={cx("relative -mb-px flex items-center gap-1.5 border-b-2 pt-1 pb-3 text-[15px] transition-colors", value === t.id ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink")}>
          {t.label}
        </Link>
      ))}
    </div>
  );
}

export function fmt(n: number | null | undefined) {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return n.toLocaleString("en-IN");
}

export function pct(n: number | null | undefined, digits = 0) {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return `${(n * 100).toFixed(digits)}%`;
}

export function fmtDate(d: string | Date | null | undefined) {
  if (!d) return "—";
  const s = typeof d === "string" ? d : d.toISOString();
  const dt = new Date(s.length === 10 ? s + "T00:00:00Z" : s);
  return dt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function Bar({ value, max, color = "var(--color-brand)", height = 6 }: { value: number; max: number; color?: string; height?: number }) {
  const w = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="w-full rounded-full bg-paper-2" style={{ height }}>
      <div className="rounded-full" style={{ width: `${w}%`, height, background: color }} />
    </div>
  );
}
