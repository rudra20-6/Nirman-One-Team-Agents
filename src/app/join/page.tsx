import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import { PROGRAM_BY_CODE } from "@/lib/programs";

const PORTALS = [
  { code: "SCHOOL", slug: "school", who: "Student, Class 6 to 10", line: "Digital lab, remedial learning and career guidance at an adopted government school." },
  { code: "SKILLS", slug: "skills", who: "Age 18 to 35, Class 10 pass", line: "Free 2 to 4 month job-linked course: CRM, retail, data entry, Tally, electrician, beauty." },
  { code: "HIRING", slug: "jobs", who: "Age 18 to 35", line: "Register for placement with Nirmaan's partner employers." },
] as const;

export default function Join() {
  return (
    <main className="min-h-screen">
      <header className="border-b border-rule bg-panel">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-6">
          <Link href="/" className="flex items-center">
            <img src="/nirmaan-logo.png" alt="Nirmaan.org" className="h-9 w-auto object-contain" />
          </Link>
          <Link href="/login" className="text-[12px] text-muted hover:text-ink">
            Staff sign-in
          </Link>
        </div>
      </header>
      <section className="mx-auto max-w-5xl px-6 py-14">
        <p className="eyebrow">Register</p>
        <h1 className="mt-2 max-w-2xl font-display text-[44px] leading-[1.05] font-medium tracking-[-0.02em]">One registration. One ID for every Nirmaan program you join.</h1>
        <p className="mt-4 max-w-xl text-[15px] text-ink-2">If you have studied, trained or applied with us before, we will find your earlier records and you keep the same ID. Choose where you want to start.</p>
        <Link href="/join/status" className="mt-6 inline-flex h-11 items-center gap-2 rounded-[10px] border border-rule-strong px-5 text-[14px] font-medium hover:border-ink/40">
          Already registered? See my record
        </Link>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {PORTALS.map((p) => {
            const c = PROGRAM_BY_CODE[p.code].color;
            return (
              <Link key={p.slug} href={`/join/${p.slug}`} className="group flex flex-col rounded-[12px] border border-rule bg-panel p-5 transition-shadow hover:shadow-lift">
                <span className="h-1.5 w-10 rounded-full" style={{ background: c }} />
                <h2 className="mt-4 font-display text-[22px] leading-tight">{PROGRAM_BY_CODE[p.code].name.split(" (")[0]}</h2>
                <p className="mt-1 text-[12px] font-medium text-ink-2">{p.who}</p>
                <p className="mt-2 flex-1 text-[13px] text-muted">{p.line}</p>
                <span className="mt-4 flex items-center gap-1 text-[13px] font-medium text-brand">
                  Start <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>
    </main>
  );
}
