import Link from "next/link";
import { StatusLookup } from "@/components/join/status-lookup";

export const metadata = { title: "My Nirmaan ID" };

export default function MyStatus() {
  return (
    <main className="min-h-screen">
      <header className="border-b border-rule">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-6">
          <Link href="/join" className="text-[19px] tracking-[-0.01em]">
            The Nirmaan Organization
          </Link>
          <Link href="/join" className="text-[14px] text-muted hover:text-ink">
            Register
          </Link>
        </div>
      </header>
      <section className="mx-auto max-w-3xl px-6 py-12">
        <div className="mb-3 text-[13px] font-medium text-muted">My Nirmaan ID</div>
        <h1 className="text-[2.5rem] leading-[1.1] tracking-[-0.02em]">See where you are, and what comes next.</h1>
        <p className="mt-4 max-w-[56ch] text-[16px] leading-relaxed text-ink-2">Enter your Nirmaan ID (or the ID from any old Nirmaan form, such as a school student ID or a skill-centre registration number) and your date of birth.</p>
        <StatusLookup />
      </section>
    </main>
  );
}
