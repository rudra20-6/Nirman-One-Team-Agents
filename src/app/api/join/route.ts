import { SignupBody, registerBeneficiary } from "@/lib/signup";

// public endpoint: small in-memory rate limit per IP (the real deployment puts a WAF / Azure Front Door in front)
const hits = new Map<string, number[]>();

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= 12) return Response.json({ ok: false, message: "Too many attempts. Please wait a minute." }, { status: 429 });
  hits.set(ip, [...recent, now]);

  const parsed = SignupBody.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ ok: false, message: parsed.error.issues[0]?.message ?? "Please check the form" }, { status: 400 });
  try {
    const r = await registerBeneficiary(parsed.data);
    return Response.json(r, { status: r.ok ? 200 : 422 });
  } catch (e) {
    return Response.json({ ok: false, message: "Something went wrong on our side. Please try again." }, { status: 500 });
  }
}
