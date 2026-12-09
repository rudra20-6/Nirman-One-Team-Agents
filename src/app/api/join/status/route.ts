import { selfView, setReferralConsent } from "@/lib/selfservice";

// public endpoint: strict per-IP rate limit so IDs cannot be guessed (the real deployment also sits behind a WAF)
const hits = new Map<string, number[]>();
function limited(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  hits.set(ip, [...recent, now]);
  return recent.length >= 8;
}

const NOT_FOUND = { ok: false, message: "We could not find a record with that ID and date of birth. Check both and try again." };

export async function POST(req: Request) {
  if (limited(req)) return Response.json({ ok: false, message: "Too many attempts. Please wait a minute." }, { status: 429 });
  const b = (await req.json().catch(() => ({}))) as { id?: string; dob?: string };
  const v = await selfView(String(b.id ?? ""), String(b.dob ?? ""));
  return v ? Response.json({ ok: true, view: v }) : Response.json(NOT_FOUND, { status: 404 });
}

export async function PUT(req: Request) {
  if (limited(req)) return Response.json({ ok: false, message: "Too many attempts. Please wait a minute." }, { status: 429 });
  const b = (await req.json().catch(() => ({}))) as { id?: string; dob?: string; consentReferral?: boolean };
  const ok = typeof b.consentReferral === "boolean" && (await setReferralConsent(String(b.id ?? ""), String(b.dob ?? ""), b.consentReferral));
  return ok ? Response.json({ ok: true }) : Response.json(NOT_FOUND, { status: 404 });
}
