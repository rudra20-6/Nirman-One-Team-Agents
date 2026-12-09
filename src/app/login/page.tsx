"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowRight } from "@phosphor-icons/react";
import { authClient } from "@/lib/auth-client";
import { btnClass, cx } from "@/components/ui/kit";

const DEMO: { email: string; who: string; role: string; bg: string }[] = [
  { email: "admin@nirmaan.org", who: "Anitha Rao", role: "Head of M&E · all programs", bg: "bg-sig-peach" },
  { email: "skills@nirmaan.org", who: "Farah Siddiqui", role: "Skill centres manager", bg: "bg-sig-mint" },
  { email: "wit@nirmaan.org", who: "Deepa Varma", role: "Women in Tech manager", bg: "bg-sig-yellow" },
  { email: "hiring@nirmaan.org", who: "Rahul Naidu", role: "Impact Hiring manager", bg: "bg-sig-cream" },
  { email: "school@nirmaan.org", who: "Srikanth Goud", role: "School Adoption lead", bg: "bg-sig-gray" },
  { email: "steward@nirmaan.org", who: "Kavitha Reddy", role: "Data steward", bg: "bg-sig-mustard" },
  { email: "funder@hysea.org", who: "HYSEA CSR desk", role: "Funder · counts only", bg: "bg-sig-gray" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@nirmaan.org");
  const [password, setPassword] = useState("nirmaan123");
  const [busy, setBusy] = useState(false);

  async function submit(e?: React.FormEvent, as?: string) {
    e?.preventDefault();
    setBusy(true);
    const { error } = await authClient.signIn.email({ email: as ?? email, password });
    setBusy(false);
    if (error) return toast.error(error.message ?? "Could not sign in");
    router.replace("/");
    router.refresh();
  }

  return (
    <main className="min-h-screen">
      <header className="border-b border-rule">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-6 lg:px-10">
          <div className="flex items-center gap-2.5">
            <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden>
              <rect width="32" height="32" rx="9" fill="#181d26" />
              <path d="M10.5 23V9l11 14V9" stroke="#f5e9d4" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
              <circle cx="23.5" cy="8.8" r="2.3" fill="#fcab79" />
            </svg>
            <span className="text-[19px] tracking-[-0.01em]">Nirmaan One</span>
          </div>
          <a href="/join" className="text-[14px] text-muted hover:text-ink">
            Beneficiary? Register here
          </a>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1440px] gap-14 px-6 py-16 lg:grid-cols-[1.15fr_1fr] lg:px-10 lg:py-24">
        <section className="settle">
          <div className="mb-5 text-[13px] font-medium text-muted">Lifecycle beneficiary tracking</div>
          <h1 className="max-w-[14ch] text-[3.5rem] leading-[1.05] tracking-[-0.025em]">
            One person. One ID. <span className="text-saffron">Every program.</span>
          </h1>
          <p className="mt-6 max-w-[52ch] text-[17px] leading-relaxed text-ink-2">
            School Adoption, Skill centres, Women in Tech and Impact Hiring each kept their own list. Nirmaan One joins them into a single journey per person, so nobody falls through the gap between programs.
          </p>

          <div className="mt-10 grid max-w-xl grid-cols-2 gap-3">
            <div className="rounded-[12px] bg-sig-dark p-5 text-white">
              <div className="text-[12.5px] text-white/60">Nirmaan One ID</div>
              <div className="mt-2 font-mono text-[20px] tracking-[0.05em]">N1-7K3F-9Q2M</div>
              <div className="mt-4 flex gap-1">
                {["#c8552b", "#178a6a", "#c4880f", "#2a6fd0"].map((c) => (
                  <span key={c} className="h-1.5 flex-1 rounded-full" style={{ background: c }} />
                ))}
              </div>
            </div>
            <div className="rounded-[12px] bg-sig-cream p-5">
              <div className="text-[12.5px] text-ink/60">Matching, on real-looking data</div>
              <div className="mt-2 text-[2rem] leading-none tracking-[-0.02em]">99.8%</div>
              <div className="mt-2 text-[12.5px] text-ink/70">of automatic links are correct</div>
            </div>
          </div>
        </section>

        <section>
          <div className="rounded-[14px] border border-rule bg-white p-7 shadow-lift">
            <h2 className="text-[1.5rem]">Staff sign-in</h2>
            <form onSubmit={submit} className="mt-5 space-y-3">
              <label className="block">
                <span className="text-[13px] font-medium text-ink">Email</span>
                <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="username" required className="mt-1.5 h-10 w-full rounded-md border border-rule-strong bg-white px-3 text-[14px] outline-none transition-[border-color,box-shadow] focus:border-[#458fff] focus:ring-2 focus:ring-[#458fff]/20" />
              </label>
              <label className="block">
                <span className="text-[13px] font-medium text-ink">Password</span>
                <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" autoComplete="current-password" required className="mt-1.5 h-10 w-full rounded-md border border-rule-strong bg-white px-3 text-[14px] outline-none transition-[border-color,box-shadow] focus:border-[#458fff] focus:ring-2 focus:ring-[#458fff]/20" />
              </label>
              <button disabled={busy} className={cx(btnClass("primary"), "h-11 w-full")}>
                {busy ? "Signing in…" : "Sign in"}
                <ArrowRight size={14} />
              </button>
            </form>

            <div className="mt-7 border-t border-rule pt-5">
              <div className="mb-3 text-[13px] font-medium text-muted">Demo accounts · password nirmaan123</div>
              <ul className="grid gap-2 sm:grid-cols-2">
                {DEMO.map((d) => (
                  <li key={d.email}>
                    <button
                      type="button"
                      onClick={() => {
                        setEmail(d.email);
                        submit(undefined, d.email);
                      }}
                      className={cx("w-full rounded-[10px] px-3.5 py-3 text-left transition-transform hover:-translate-y-0.5", d.bg)}
                    >
                      <span className="block text-[14px] font-medium text-ink">{d.who}</span>
                      <span className="block text-[12.5px] text-ink/70">{d.role}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
