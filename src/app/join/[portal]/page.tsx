import Link from "next/link";
import { notFound } from "next/navigation";
import { PROGRAM_BY_CODE } from "@/lib/programs";
import { JoinForm } from "@/components/join/join-form";

const SLUGS = { school: "SCHOOL", skills: "SKILLS", jobs: "HIRING" } as const;

export default async function JoinPortal({ params }: { params: Promise<{ portal: string }> }) {
  const { portal } = await params;
  const code = SLUGS[portal as keyof typeof SLUGS];
  if (!code) notFound();
  const p = PROGRAM_BY_CODE[code];
  return (
    <main className="min-h-screen">
      <header className="border-b border-rule bg-panel">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-6">
          <Link href="/join" className="font-display text-[19px] text-brand">
            The Nirmaan Organization
          </Link>
          <span className="flex items-center gap-1.5 text-[12px] text-ink-2">
            <span className="h-2 w-2 rounded-[2px]" style={{ background: p.color }} /> {p.shortName}
          </span>
        </div>
      </header>
      <section className="mx-auto max-w-3xl px-6 py-10">
        <p className="eyebrow">Register</p>
        <h1 className="mt-1 font-display text-[34px] leading-tight font-medium">{p.name.split(" (")[0]}</h1>
        <p className="mt-2 max-w-xl text-[14px] text-ink-2">{p.eligibility.notes}</p>
        <JoinForm program={code as "SCHOOL" | "SKILLS" | "HIRING"} />
      </section>
    </main>
  );
}
