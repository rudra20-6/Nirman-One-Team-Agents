"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle, XCircle } from "@phosphor-icons/react";
import { btnClass, cx } from "@/components/ui/kit";

type Program = "SCHOOL" | "SKILLS" | "HIRING";

const DISTRICTS = ["Hyderabad", "Rangareddy", "Medchal-Malkajgiri", "Sangareddy", "Nalgonda", "Warangal", "Hanamkonda", "Karimnagar", "Khammam", "Nizamabad", "Mahabubnagar", "Siddipet", "Adilabad", "Medak"];
const EDUCATION: Record<Program, string[]> = {
  SCHOOL: ["Class 6", "Class 7", "Class 8", "Class 9", "Class 10"],
  SKILLS: ["Class 10", "Class 12 / Intermediate", "Diploma / ITI", "Graduate"],
  HIRING: ["Class 10", "Class 12 / Intermediate", "Diploma / ITI", "Graduate", "Postgraduate"],
};

interface Result {
  ok: boolean;
  n1Id?: string;
  message: string;
  existing?: boolean;
  failures?: string[];
  eligibleFor?: { program: string; verdict: string }[];
}

const input = "mt-1 h-10 w-full rounded-[7px] border border-rule-strong bg-panel px-3 text-[14px] outline-none focus:border-brand";

export function JoinForm({ program }: { program: Program }) {
  const [f, setF] = useState({ fullName: "", gender: "", dob: "", phone: "", email: "", guardianName: "", guardianPhone: "", district: "", education: "", degree: "", passoutYear: "", institution: "", n1Id: "" });
  const [consent, setConsent] = useState(false);
  const [referral, setReferral] = useState(true);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((s) => ({ ...s, [k]: e.target.value }));
  const minor = f.dob ? (Date.now() - new Date(f.dob).getTime()) / 31557600000 < 18 : program === "SCHOOL";
  const grad = f.education === "Graduate" || f.education === "Postgraduate";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await fetch("/api/join", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...f, program, consent, consentReferral: referral }) });
    setRes(await r.json());
    setBusy(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (res?.ok)
    return (
      <div className="mt-8 rounded-[12px] border border-[#c5e3cf] bg-good-soft p-6">
        <div className="flex items-center gap-2 text-good">
          <CheckCircle size={22} weight="fill" /> <span className="font-display text-[22px]">{res.message}</span>
        </div>
        <p className="mt-4 text-[13px] text-ink-2">Your Nirmaan ID. Keep it: it is the same in every program, and you can give it at any centre or school.</p>
        <div className="mt-2 inline-block rounded-[8px] bg-brand px-4 py-2 font-mono text-[24px] tracking-[0.06em] text-white">{res.n1Id}</div>
        {!!res.eligibleFor?.length && <p className="mt-4 text-[13px] text-ink-2">You may also be eligible for: {res.eligibleFor.map((e) => e.program.replace("WIT", "Women in Tech").replace("HIRING", "Impact Hiring").replace("SKILLS", "Skill centres").replace("SCHOOL", "School program")).join(", ")}. Our team will contact you.</p>}
        <Link href="/join" className={cx(btnClass("secondary"), "mt-5")}>
          Back
        </Link>
      </div>
    );

  return (
    <form onSubmit={submit} className="mt-8 space-y-5 rounded-[12px] border border-rule bg-panel p-6">
      {res && !res.ok && (
        <div className="flex gap-2 rounded-[8px] border border-[#efc7c0] bg-bad-soft p-3 text-[13px] text-bad">
          <XCircle size={18} weight="fill" className="shrink-0" />
          <div>
            {res.message}
            {res.failures?.map((x) => (
              <div key={x}>{x}</div>
            ))}
          </div>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="sm:col-span-2">
          <span className="text-[12px] font-medium text-ink-2">Full name *</span>
          <input required className={input} value={f.fullName} onChange={set("fullName")} />
        </label>
        <label>
          <span className="text-[12px] font-medium text-ink-2">Gender *</span>
          <select required className={input} value={f.gender} onChange={set("gender")}>
            <option value="">Select</option>
            <option value="F">Female</option>
            <option value="M">Male</option>
            <option value="O">Other</option>
          </select>
        </label>
        <label>
          <span className="text-[12px] font-medium text-ink-2">Date of birth *</span>
          <input required type="date" className={input} value={f.dob} onChange={set("dob")} max={new Date().toISOString().slice(0, 10)} />
        </label>
        <label>
          <span className="text-[12px] font-medium text-ink-2">Your mobile {minor ? "" : "*"}</span>
          <input required={!minor} inputMode="tel" className={input} value={f.phone} onChange={set("phone")} placeholder="10 digits" />
        </label>
        <label>
          <span className="text-[12px] font-medium text-ink-2">Email</span>
          <input type="email" className={input} value={f.email} onChange={set("email")} />
        </label>
        {(minor || program === "SCHOOL") && (
          <>
            <label>
              <span className="text-[12px] font-medium text-ink-2">Parent / guardian name *</span>
              <input required className={input} value={f.guardianName} onChange={set("guardianName")} />
            </label>
            <label>
              <span className="text-[12px] font-medium text-ink-2">Parent / guardian mobile *</span>
              <input required inputMode="tel" className={input} value={f.guardianPhone} onChange={set("guardianPhone")} />
            </label>
          </>
        )}
        <label>
          <span className="text-[12px] font-medium text-ink-2">District</span>
          <select className={input} value={f.district} onChange={set("district")}>
            <option value="">Select</option>
            {DISTRICTS.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="text-[12px] font-medium text-ink-2">{program === "SCHOOL" ? "Class" : "Highest education"} *</span>
          <select required className={input} value={f.education} onChange={set("education")}>
            <option value="">Select</option>
            {EDUCATION[program].map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        {grad && (
          <>
            <label>
              <span className="text-[12px] font-medium text-ink-2">Degree</span>
              <input className={input} value={f.degree} onChange={set("degree")} placeholder="B.Sc, B.Tech, BCA…" />
            </label>
            <label>
              <span className="text-[12px] font-medium text-ink-2">Year of passing</span>
              <input inputMode="numeric" className={input} value={f.passoutYear} onChange={set("passoutYear")} placeholder="2025" />
            </label>
          </>
        )}
        <label className="sm:col-span-2">
          <span className="text-[12px] font-medium text-ink-2">Nirmaan ID, if you already have one (optional)</span>
          <input className={cx(input, "font-mono")} value={f.n1Id} onChange={set("n1Id")} placeholder="N1-XXXX-XXXX" />
          <span className="mt-1 block text-[11.5px] text-muted">Not needed. We also find you from your name, date of birth and phone number.</span>
        </label>
      </div>
      <div className="space-y-2 border-t border-rule pt-4 text-[13px]">
        <label className="flex gap-2">
          <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 accent-brand" />
          <span>I agree that Nirmaan may store these details and use them to run its programs. {minor && "My parent or guardian has agreed."} *</span>
        </label>
        <label className="flex gap-2">
          <input type="checkbox" checked={referral} onChange={(e) => setReferral(e.target.checked)} className="mt-0.5 accent-brand" />
          <span>Nirmaan may contact me about other programs (courses, jobs) I may be eligible for.</span>
        </label>
      </div>
      <button disabled={busy || !consent} className={cx(btnClass("primary"), "h-10 w-full")}>
        {busy ? "Registering…" : "Register"}
      </button>
    </form>
  );
}
