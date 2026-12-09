/**
 * Email and SMS to beneficiaries, from inside the platform.
 *  - Email goes out through SMTP when SMTP_HOST is set (Azure Communication Services, SendGrid, Gmail...).
 *  - SMS goes to SMS_WEBHOOK_URL when set (any gateway: MSG91, Twilio, Kaleyra) as JSON {to, body}.
 *  - Otherwise the message is kept in the Outbox with status "logged", so demos never send real messages.
 * Rules: people who withdrew referral consent are skipped for "next step" invitations; minors are reached
 * through the guardian's phone; every message is written to the person's record and the audit trail.
 */
import { sql } from "drizzle-orm";
import { getDb, rows, schema } from "@/db/client";
import { ageOn } from "./normalize";
import { programName } from "./programs";
import { RULE_BY_ID } from "./outreach-rules";
import { announce } from "./live";

export * from "./templates";
import { render, type Channel } from "./templates";

interface Target {
  n1_id: string;
  full_name: string;
  dob: string | null;
  phone: string | null;
  guardian_phone: string | null;
  email: string | null;
  consent_referral: boolean;
  outreach_id: number | null;
  rule_id: string | null;
  kind: string | null;
  reason: string | null;
  batch_id: string | null;
  course: string | null;
  batch_start: string | null;
  centre: string | null;
  target_program: string | null;
}

export interface SendRequest {
  channel: Channel;
  subject?: string;
  body: string;
  n1Ids?: string[];
  outreachIds?: number[];
  sender: { name: string; email: string };
  dryRun?: boolean;
}

export interface SendResult {
  sent: number;
  logged: number;
  failed: number;
  skipped: { n1Id: string; name: string; why: string }[];
  previews: { n1Id: string; to: string; subject?: string; body: string }[];
}

const HELPLINE = process.env.NIRMAAN_HELPLINE ?? "1800-599-0019";

async function targets(req: SendRequest): Promise<Target[]> {
  const base = sql`
    SELECT p.n1_id, p.full_name, p.dob, p.phone, p.guardian_phone, p.email, p.consent_referral,
      o.id AS outreach_id, o.rule_id, o.kind, o.reason, o.suggested_batch_id AS batch_id, o.target_program,
      b.course, b.start_date AS batch_start, s.name AS centre
    FROM persons p`;
  if (req.outreachIds?.length)
    return rows<Target>(sql`${base} JOIN outreach o ON o.n1_id = p.n1_id
      LEFT JOIN batches b ON b.id = o.suggested_batch_id LEFT JOIN sites s ON s.id = b.site_id
      WHERE o.id IN (${sql.join(req.outreachIds.map((i) => sql`${i}`), sql`, `)})`);
  if (req.n1Ids?.length)
    return rows<Target>(sql`${base} LEFT JOIN LATERAL (SELECT * FROM outreach o WHERE o.n1_id = p.n1_id AND o.status = 'open' ORDER BY o.priority LIMIT 1) o ON true
      LEFT JOIN batches b ON b.id = o.suggested_batch_id LEFT JOIN sites s ON s.id = b.site_id
      WHERE p.n1_id IN (${sql.join(req.n1Ids.map((i) => sql`${i}`), sql`, `)})`);
  return [];
}

function varsFor(t: Target, sender: string): Record<string, string> {
  const first = t.full_name.split(" ").find((w) => w.length > 1 && !w.endsWith(".")) ?? t.full_name;
  const reasonShort = t.reason ? t.reason.split(". ")[0].replace(/^(\w)/, (c) => c.toLowerCase()) : "";
  return {
    first_name: first,
    full_name: t.full_name,
    n1: t.n1_id,
    program: programName(t.target_program),
    course: t.course ?? "job-linked",
    batch: t.batch_id ?? "",
    batch_start: t.batch_start ? new Date(t.batch_start + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }) : "soon",
    centre: t.centre ?? "your nearest Nirmaan centre",
    reason_short: reasonShort,
    sender,
    helpline: HELPLINE,
  };
}

let transport: import("nodemailer").Transporter | null | undefined;
async function mailer() {
  if (transport !== undefined) return transport;
  if (!process.env.SMTP_HOST) return (transport = null);
  const nodemailer = await import("nodemailer");
  transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  return transport;
}

export async function sendMessages(req: SendRequest): Promise<SendResult> {
  const list = await targets(req);
  const res: SendResult = { sent: 0, logged: 0, failed: 0, skipped: [], previews: [] };
  const db = await getDb();
  const mail = req.dryRun ? null : await mailer();

  for (const t of list) {
    const rule = t.rule_id ? RULE_BY_ID[t.rule_id] : null;
    if (!t.consent_referral && rule?.kind === "next_step") {
      res.skipped.push({ n1Id: t.n1_id, name: t.full_name, why: "withdrew consent for referrals" });
      continue;
    }
    const minor = (ageOn(t.dob) ?? 99) < 18;
    let to: string | null = null;
    if (req.channel === "email") to = minor ? null : t.email;
    else to = minor ? (t.guardian_phone ?? null) : (t.phone ?? t.guardian_phone);
    if (!to) {
      res.skipped.push({ n1Id: t.n1_id, name: t.full_name, why: req.channel === "email" ? (minor ? "under 18: contact the guardian by SMS" : "no email on record") : "no mobile number on record" });
      continue;
    }
    const v = varsFor(t, req.sender.name);
    const body = render(req.body, v);
    const subject = req.channel === "email" ? render(req.subject ?? "", v) : undefined;
    if (req.dryRun) {
      if (res.previews.length < 5) res.previews.push({ n1Id: t.n1_id, to, subject, body });
      continue;
    }
    let status: "sent" | "logged" | "failed" = "logged";
    let provider = "outbox";
    let error: string | null = null;
    try {
      if (req.channel === "email" && mail) {
        await mail.sendMail({ from: process.env.SMTP_FROM || req.sender.email, replyTo: req.sender.email, to, subject, text: body });
        status = "sent";
        provider = "smtp";
      } else if (req.channel === "sms" && process.env.SMS_WEBHOOK_URL) {
        const r = await fetch(process.env.SMS_WEBHOOK_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ to: `+91${to}`, body }) });
        if (!r.ok) throw new Error(`SMS gateway answered ${r.status}`);
        status = "sent";
        provider = "sms-webhook";
      }
    } catch (e) {
      status = "failed";
      error = (e as Error).message;
    }
    await db.insert(schema.messages).values({ n1Id: t.n1_id, outreachId: t.outreach_id, channel: req.channel, toAddress: to, subject: subject ?? null, body, status, provider, error, sentBy: req.sender.email });
    if (t.outreach_id && status !== "failed")
      await db.execute(sql`UPDATE outreach SET status = CASE WHEN status = 'open' THEN 'contacted' ELSE status END, last_contacted_at = now(), updated_at = now() WHERE id = ${t.outreach_id}`);
    res[status]++;
  }

  if (!req.dryRun && res.sent + res.logged + res.failed > 0) {
    const n = res.sent + res.logged;
    const one = list.length === 1 ? list[0] : null;
    await announce(req.sender.email, "message.send", {
      title: one ? `${req.sender.name} sent ${req.channel === "email" ? "an email" : "an SMS"} to ${one.full_name}` : `${req.sender.name} messaged ${n} people by ${req.channel === "email" ? "email" : "SMS"}`,
      detail: `${res.sent} delivered · ${res.logged} in outbox${res.failed ? ` · ${res.failed} failed` : ""}${res.skipped.length ? ` · ${res.skipped.length} skipped` : ""}`,
      n1Id: one?.n1_id,
      program: one?.target_program ?? undefined,
    });
  }
  return res;
}

export function deliveryMode() {
  return { email: process.env.SMTP_HOST ? "smtp" : "outbox", sms: process.env.SMS_WEBHOOK_URL ? "gateway" : "outbox" };
}
