import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { EnvelopeSimple, Warning, CheckCircle, XCircle, Question, ArrowSquareOut } from "@phosphor-icons/react/dist/ssr";
import { requireStaff, canSeePII, canEdit } from "@/lib/session";
import { getPerson } from "@/lib/person";
import { parseN1Id } from "@/lib/n1id";
import { ageOn, districtLabel, maskPhone } from "@/lib/normalize";
import { EDUCATION_LABEL, programName } from "@/lib/programs";
import { getProgramMap } from "@/lib/programs-db";
import { RULE_BY_ID } from "@/lib/outreach";
import { Panel, PanelTitle, KV, Chip, ProgramChip, ProgramDot, StatusPill, Table, fmtDate, Empty, btnClass, cx } from "@/components/ui/kit";
import { Composer } from "@/components/messaging/composer";
import { PersonAsk } from "@/components/ask/person-ask";
import { OutreachStatusMenu } from "@/components/outreach/status-menu";

const CHECK_ICON = { pass: CheckCircle, fail: XCircle, unknown: Question };
const CHECK_TONE = { pass: "text-good", fail: "text-bad", unknown: "text-warn" };
const VERDICT_TONE = { eligible: "good", not_eligible: "bad", needs_info: "warn" } as const;
const VERDICT_LABEL = { eligible: "Eligible", not_eligible: "Not eligible", needs_info: "Needs info" };

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaff();
  const { id: raw } = await params;
  if (!canSeePII(staff)) redirect("/people");
  const id = parseN1Id(decodeURIComponent(raw)) ?? decodeURIComponent(raw);
  if (id !== raw) redirect(`/people/${id}`);
  const [b, progMap] = await Promise.all([getPerson(id), getProgramMap(true)]);
  if (!b) notFound();
  if (b.redirectedFrom) redirect(`/people/${b.person.n1Id}`);
  const p = b.person;
  const age = ageOn(p.dob);
  const qr = await QRCode.toString(p.n1Id, { type: "svg", margin: 0, color: { dark: "#f4f1ea", light: "#0000" } });
  const portals = [...new Set(b.sources.map((s) => s.portal))];
  const minor = (age ?? 99) < 18;

  return (
    <>
      <div className="mb-8 grid gap-6 pt-8 lg:grid-cols-[340px_1fr]">
        {/* ID card */}
        <div className="grain relative overflow-hidden rounded-[12px] bg-brand p-5 text-[#efe9dc]">
          <div className="flex items-start justify-between">
            <div>
              <div className="eyebrow !text-[#a9bcb1]">Nirmaan One ID</div>
              <div className="mt-1.5 font-mono text-[22px] tracking-[0.06em] text-white">{p.n1Id}</div>
            </div>
            <div className="h-[72px] w-[72px]" dangerouslySetInnerHTML={{ __html: qr }} />
          </div>
          <div className="mt-4 flex flex-wrap gap-1">
            {portals.map((c) => (
              <span key={c} className="flex items-center gap-1 rounded-[4px] bg-white/10 px-1.5 py-0.5 text-[11px]">
                <ProgramDot code={c} size={7} color={progMap[c]?.color} /> {progMap[c]?.shortName ?? programName(c)}
              </span>
            ))}
          </div>
          <div className="mt-4 border-t border-white/15 pt-3 text-[11.5px] leading-relaxed text-[#b9c9bf]">
            {b.sources.length} record{b.sources.length === 1 ? "" : "s"} from {portals.length} portal{portals.length === 1 ? "" : "s"} · first seen {fmtDate(b.events[0]?.occurred_on ?? b.enrollments[0]?.started_on)}
            {b.mergedIds.length > 0 && <div>Also known as {b.mergedIds.join(", ")} (merged)</div>}
          </div>
        </div>

        {/* name + actions */}
        <div className="flex flex-col justify-between border-b border-rule pb-5">
          <div>
            <div className="eyebrow mb-1.5">
              <Link href="/people" className="hover:underline">
                People
              </Link>{" "}
              / Profile
            </div>
            <h1 className="font-display text-[34px] leading-[1.05] font-medium tracking-[-0.01em]">{p.fullName}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-ink-2">
              <span>{p.gender === "F" ? "Female" : p.gender === "M" ? "Male" : p.gender === "O" ? "Other" : "Gender not recorded"}</span>
              <span className="text-faint">·</span>
              <span>
                {age !== null ? `${age} years` : "Age unknown"}
                {p.dobQuality && p.dobQuality !== "exact" && <span className="ml-1 text-[11.5px] text-warn">(DOB {p.dobQuality.replace("_", " ")})</span>}
              </span>
              <span className="text-faint">·</span>
              <span>{districtLabel(p.district) || "District unknown"}</span>
              {minor && <Chip tone="info">Minor · guardian contact</Chip>}
              {!p.consentReferral && <Chip tone="warn">No referral consent</Chip>}
            </div>
            {b.reviews.length > 0 && (
              <Link href="/review" className="mt-3 inline-flex items-center gap-1.5 rounded-[7px] border border-[#f0dbaa] bg-warn-soft px-2.5 py-1 text-[12px] text-warn">
                <Warning size={13} /> {b.reviews.length} possible duplicate{b.reviews.length > 1 ? "s" : ""} waiting for a steward
              </Link>
            )}
          </div>
          {canEdit(staff) && (
            <div className="mt-4 flex flex-wrap gap-2">
              <Composer
                label={p.fullName}
                n1Ids={[p.n1Id]}
                ruleId={b.outreach.find((o) => o.status === "open")?.rule_id}
                defaultChannel={p.email && !minor ? "email" : "sms"}
                trigger={
                  <button className={btnClass("primary")}>
                    <EnvelopeSimple size={14} /> Message
                  </button>
                }
              />
              <PersonAsk n1Id={p.n1Id} name={p.fullName} />
              <a className={btnClass("secondary")} href={`/api/people/${p.n1Id}/export`}>
                Export record (JSON)
              </a>
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="min-w-0 space-y-6">
          <Panel>
            <PanelTitle note="Built from every portal record, in date order">Journey</PanelTitle>
            {b.events.length === 0 ? (
              <Empty title="No events yet" />
            ) : (
              <ol className="relative ml-2 border-l-2 border-rule">
                {b.events.map((e, i) => {
                  const yr = e.occurred_on.slice(0, 4);
                  const showYear = i === 0 || b.events[i - 1].occurred_on.slice(0, 4) !== yr;
                  return (
                    <li key={e.id} className="relative pb-3 pl-5">
                      {showYear && <div className="-ml-5 mb-2 pt-1 pl-5 font-display text-[15px] text-ink-2">{yr}</div>}
                      <span className="absolute top-[3px] -left-[6px] h-[10px] w-[10px] rounded-full border-2 border-panel" style={{ background: e.program ? progMap[e.program]?.color : "#a8a294", top: showYear ? 34 : 4 }} />
                      <div className="flex items-baseline gap-3">
                        <span className="w-[64px] shrink-0 font-mono text-[11px] text-muted">{fmtDate(e.occurred_on).replace(` ${yr}`, "")}</span>
                        <span className="text-[13px] text-ink">{e.title}</span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </Panel>

          <Panel pad={false}>
            <div className="p-5 pb-0">
              <PanelTitle note="Each program's own reference number is kept">Enrolments</PanelTitle>
            </div>
            <Table>
              <thead>
                <tr>
                  <th>Program</th>
                  <th>Reference</th>
                  <th>Course / class</th>
                  <th>Where</th>
                  <th>Dates</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {b.enrollments.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <ProgramChip code={e.program} />
                    </td>
                    <td className="font-mono text-[12px]">{e.ref}</td>
                    <td className="text-[12.5px]">
                      {e.course ?? (e.details.class ? `Class ${e.details.class}` : "—")}
                      {e.batch_id && (
                        <Link href={`/stats/batches/${e.batch_id}`} className="block font-mono text-[11px] text-muted hover:underline">
                          {e.batch_id}
                        </Link>
                      )}
                    </td>
                    <td className="text-[12.5px] text-ink-2">{e.site_name ?? (e.details.employer as string) ?? (e.details.school as string) ?? "—"}</td>
                    <td className="font-mono text-[11.5px] whitespace-nowrap text-ink-2">
                      {e.started_on ?? "?"} → {e.ended_on ?? "now"}
                    </td>
                    <td>
                      <StatusPill status={e.status} />
                      {e.program === "SKILLS" && e.details.certified === true && <Chip className="ml-1" tone="brand">Certified</Chip>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Panel>

          <Panel pad={false}>
            <div className="p-5 pb-0">
              <PanelTitle note="The old portal IDs still find this person. Every link shows how it was made.">IDs across portals</PanelTitle>
            </div>
            <Table>
              <thead>
                <tr>
                  <th>Portal</th>
                  <th>Portal ID</th>
                  <th>Name as written</th>
                  <th>Came in through</th>
                  <th>How it was linked</th>
                </tr>
              </thead>
              <tbody>
                {b.sources.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <ProgramChip code={s.portal} />
                    </td>
                    <td className="font-mono text-[12px]">{s.portal_record_id}</td>
                    <td className="text-[12.5px]">
                      {String(s.norm.fullName ?? "")}
                      <span className="block font-mono text-[11px] text-muted">
                        {String(s.norm.dob ?? "no DOB")} · {s.norm.phone ? maskPhone(String(s.norm.phone)) : "no phone"}
                      </span>
                    </td>
                    <td className="text-[12px] text-ink-2">
                      {s.channel === "migration" ? "Migration" : s.channel === "signup" ? "Portal sign-up" : "Bulk upload"}
                      {s.file_name && <span className="block truncate font-mono text-[11px] text-muted">{s.file_name}</span>}
                    </td>
                    <td className="text-[12px]">
                      <LinkRule rule={s.match_rule} score={s.match_score} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel>
            <PanelTitle>Profile</PanelTitle>
            <KV
              cols={2}
              items={[
                ["Date of birth", p.dob ? fmtDate(p.dob) : null],
                ["Mobile", p.phone],
                ["Email", p.email],
                ["Guardian", p.guardianName],
                ["Guardian mobile", p.guardianPhone],
                ["City / pincode", [p.city, p.pincode].filter(Boolean).join(" · ")],
                ["Education", p.educationLevel ? `${EDUCATION_LABEL[p.educationLevel]}${p.educationStatus === "studying" ? " (studying)" : ""}` : null],
                ["Degree / year", [p.degree, p.passoutYear].filter(Boolean).join(" · ")],
                ["Institution", p.institution],
                ["Contact details as of", p.contactAsOf ? fmtDate(p.contactAsOf) : null],
              ]}
            />
          </Panel>

          <Panel>
            <PanelTitle note="Checked against each program's current rules">Eligibility</PanelTitle>
            <div className="space-y-2">
              {Object.entries(b.eligibility).map(([code, r]) => (
                <details key={code} className="group rounded-[8px] border border-rule">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2">
                    <ProgramChip code={code} label={progMap[code]?.shortName} color={progMap[code]?.color} />
                    <Chip tone={VERDICT_TONE[r.verdict]}>{VERDICT_LABEL[r.verdict]}</Chip>
                  </summary>
                  <ul className="space-y-1 border-t border-rule px-3 py-2">
                    {r.checks.map((c) => {
                      const I = CHECK_ICON[c.status];
                      return (
                        <li key={c.id} className="flex items-start gap-2 text-[12px]">
                          <I size={14} weight="fill" className={cx("mt-[1px] shrink-0", CHECK_TONE[c.status])} />
                          <span>
                            <span className="text-ink">{c.label}</span>
                            <span className="text-muted"> — {c.detail}</span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </details>
              ))}
            </div>
          </Panel>

          <Panel>
            <PanelTitle note="Suggested by the reach-out rules">Reach out</PanelTitle>
            {b.outreach.length === 0 ? (
              <p className="text-[12.5px] text-muted">No suggestions for this person right now.</p>
            ) : (
              <ul className="space-y-2.5">
                {b.outreach.map((o) => (
                  <li key={o.id} className="rounded-[8px] border border-rule p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-medium">{RULE_BY_ID[o.rule_id]?.title ?? o.rule_id}</span>
                      {canEdit(staff) ? <OutreachStatusMenu id={o.id} status={o.status} /> : <StatusPill status={o.status} />}
                    </div>
                    <p className="mt-1 text-[12px] text-ink-2">{o.reason}</p>
                    <div className="mt-1.5 flex items-center gap-2 text-[11px] text-muted">
                      <ProgramDot code={o.owner_program} size={7} /> {programName(o.owner_program)} team
                      {o.suggested_batch_id && <span className="font-mono">· {o.suggested_batch_id}</span>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel>
            <PanelTitle
              right={
                <Link href={`/outbox?n1=${p.n1Id}`} className="flex items-center gap-1 text-[12px] text-brand hover:underline">
                  Outbox <ArrowSquareOut size={11} />
                </Link>
              }
            >
              Messages
            </PanelTitle>
            {b.messages.length === 0 ? (
              <p className="text-[12.5px] text-muted">Nothing sent yet.</p>
            ) : (
              <ul className="space-y-2">
                {b.messages.map((m) => (
                  <li key={m.id} className="rounded-[8px] border border-rule p-2.5">
                    <div className="flex items-center justify-between text-[11px] text-muted">
                      <span className="font-mono uppercase">
                        {m.channel} → {m.to_address}
                      </span>
                      <StatusPill status={m.status} />
                    </div>
                    {m.subject && <div className="mt-1 text-[12.5px] font-medium">{m.subject}</div>}
                    <p className="mt-0.5 line-clamp-3 text-[12px] whitespace-pre-wrap text-ink-2">{m.body}</p>
                    <div className="mt-1 text-[10.5px] text-faint">
                      {m.sent_by} · {new Date(m.created_at).toLocaleString("en-IN")}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}

function LinkRule({ rule, score }: { rule: string | null; score: number | null }) {
  if (rule === "new") return <span className="text-muted">First record (ID issued)</span>;
  if (rule === "exact_portal_id") return <Chip tone="brand">Same portal ID</Chip>;
  if (rule === "n1_id_given") return <Chip tone="brand">N1 ID given at sign-up</Chip>;
  if (rule === "auto_link")
    return (
      <span>
        <Chip tone="good">Auto-linked</Chip> <span className="font-mono text-[11px] text-muted">{score ? `${(score * 100).toFixed(1)}%` : ""}</span>
      </span>
    );
  if (rule === "steward_merge") return <Chip tone="info">Merged by steward</Chip>;
  if (rule === "review_pending") return <Chip tone="warn">Waiting for review</Chip>;
  return <span className="text-muted">{rule ?? "—"}</span>;
}
