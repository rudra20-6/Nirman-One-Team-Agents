import Link from "next/link";
import { CaretLeft, CaretRight } from "@phosphor-icons/react/dist/ssr";
import { cx } from "./kit";

export const PAGE_SIZES = [10, 50, 100] as const;

/** Reads ?page and ?size from the address. Default is 10 per page. */
export function getPaging(sp: Record<string, string | undefined>, def = 10) {
  const size = (PAGE_SIZES as readonly number[]).includes(Number(sp.size)) ? Number(sp.size) : def;
  const page = Math.max(1, Number(sp.page) || 1);
  return { page, size, offset: (page - 1) * size };
}

function windowed(page: number, pages: number): (number | "…")[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const set = new Set([1, 2, pages - 1, pages, page - 1, page, page + 1]);
  const out: (number | "…")[] = [];
  let prev = 0;
  for (const n of [...set].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b)) {
    if (n - prev > 1) out.push("…");
    out.push(n);
    prev = n;
  }
  return out;
}

/** Footer for a long list: how many to show (10 / 50 / 100), where you are, previous / next. Works with plain links, so it is shareable and needs no JavaScript. */
export function Pagination({ path, params = {}, page, size, total, className }: { path: string; params?: Record<string, string | undefined>; page: number; size: number; total: number; className?: string }) {
  const pages = Math.max(1, Math.ceil(total / size));
  const cur = Math.min(page, pages);
  const href = (over: Record<string, string | number | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...params, ...over })) if (v !== undefined && v !== "") u.set(k, String(v));
    if (u.get("page") === "1") u.delete("page");
    if (u.get("size") === "10") u.delete("size");
    const s = u.toString();
    return s ? `${path}?${s}` : path;
  };
  const from = total === 0 ? 0 : (cur - 1) * size + 1;
  const to = Math.min(cur * size, total);
  if (total <= PAGE_SIZES[0] && size === PAGE_SIZES[0]) return null;
  return (
    <nav aria-label="Pagination" className={cx("flex flex-wrap items-center justify-between gap-3 border-t border-rule px-4 py-3 text-[13px] text-muted", className)}>
      <div className="flex items-center gap-2">
        <span>Show</span>
        <div className="inline-flex rounded-[8px] border border-rule p-0.5">
          {PAGE_SIZES.map((n) => (
            <Link key={n} href={href({ size: n, page: 1 })} scroll={false} className={cx("rounded-[6px] px-2.5 py-0.5 tabular", n === size ? "bg-ink text-white" : "text-ink-2 hover:bg-paper-2")}>
              {n}
            </Link>
          ))}
        </div>
      </div>
      <span className="tabular">
        {from.toLocaleString("en-IN")}–{to.toLocaleString("en-IN")} of {total.toLocaleString("en-IN")}
      </span>
      <div className="flex items-center gap-1">
        {cur > 1 ? (
          <Link href={href({ page: cur - 1 })} aria-label="Previous page" className="grid h-8 w-8 place-items-center rounded-md border border-rule text-ink hover:bg-paper-2">
            <CaretLeft size={14} />
          </Link>
        ) : (
          <span className="grid h-8 w-8 place-items-center rounded-md border border-rule text-faint">
            <CaretLeft size={14} />
          </span>
        )}
        {windowed(cur, pages).map((n, i) =>
          n === "…" ? (
            <span key={`e${i}`} className="px-1 text-faint">
              …
            </span>
          ) : (
            <Link key={n} href={href({ page: n })} aria-current={n === cur ? "page" : undefined} className={cx("grid h-8 min-w-8 place-items-center rounded-md px-1.5 tabular", n === cur ? "bg-ink text-white" : "text-ink-2 hover:bg-paper-2")}>
              {n}
            </Link>
          ),
        )}
        {cur < pages ? (
          <Link href={href({ page: cur + 1 })} aria-label="Next page" className="grid h-8 w-8 place-items-center rounded-md border border-rule text-ink hover:bg-paper-2">
            <CaretRight size={14} />
          </Link>
        ) : (
          <span className="grid h-8 w-8 place-items-center rounded-md border border-rule text-faint">
            <CaretRight size={14} />
          </span>
        )}
      </div>
    </nav>
  );
}
