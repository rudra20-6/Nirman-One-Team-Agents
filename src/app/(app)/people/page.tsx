import Link from "next/link";
import { sql, type SQL } from "drizzle-orm";
import { rows } from "@/db/client";
import { requireStaff, canSeePII } from "@/lib/session";
import { PROGRAMS, EDUCATION_LABEL } from "@/lib/programs";
import { ageOn, districtLabel, maskPhone } from "@/lib/normalize";
import { search } from "@/lib/search";
import { PageHeader, Panel, Table, N1, ProgramDot, fmt, Empty, StatusPill, btnClass, cx } from "@/components/ui/kit";

const PAGE = 50;

type Row = {
  n1_id: string;
  full_name: string;
  gender: string | null;
  dob: string | null;
  district: string | null;
  phone: string | null;
  education_level: string | null;
  enr: { program: string; status: string }[] | null;
  sources: number;
};

export default async function People({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const staff = await requireStaff();
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const program = sp.program ?? "";
  const status = sp.status ?? "";
  const multi = sp.multi === "1";
  const page = Math.max(1, Number(sp.page) || 1);

  if (!canSeePII(staff))
    return (
      <>
        <PageHeader eyebrow="People" title="Registry" />
        <Empty title="Funder accounts see aggregates only">Individual profiles are visible to Nirmaan staff. See Stats for program-level numbers.</Empty>
      </>
    );

  let list: Row[] = [];
  let total = 0;
  let searched: Awaited<ReturnType<typeof search>> | null = null;

  if (q) {
    searched = await search(q, 50);
  } else {
    const where: SQL[] = [sql`p.status = 'active'`];
    if (program) where.push(sql`EXISTS (SELECT 1 FROM enrollments e WHERE e.n1_id = p.n1_id AND e.program = ${program} ${status ? sql`AND e.status = ${status}` : sql``})`);
    if (multi) where.push(sql`(SELECT count(DISTINCT program) FROM enrollments e WHERE e.n1_id = p.n1_id) >= 2`);
    if (sp.district) where.push(sql`p.district = ${sp.district}`);
    const w = sql.join(where, sql` AND `);
    [{ total }] = await rows<{ total: number }>(sql`SELECT count(*)::int AS total FROM persons p WHERE ${w}`);
    list = await rows<Row>(sql`
      SELECT p.n1_id, p.full_name, p.gender, p.dob, p.district, p.phone, p.education_level,
        (SELECT json_agg(json_build_object('program', e.program, 'status', e.status) ORDER BY e.started_on) FROM enrollments e WHERE e.n1_id = p.n1_id) AS enr,
        (SELECT count(*)::int FROM source_records s WHERE s.n1_id = p.n1_id) AS sources
      FROM persons p WHERE ${w}
      ORDER BY p.updated_at DESC, p.n1_id
      LIMIT ${PAGE} OFFSET ${(page - 1) * PAGE}`);
  }

  const qs = (over: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    const merged = { q, program, status, multi: multi ? "1" : "", district: sp.district, page: String(page), ...over };
    for (const [k, v] of Object.entries(merged)) if (v && !(k === "page" && v === "1")) u.set(k, v);
    const s = u.toString();
    return s ? `/people?${s}` : "/people";
  };

  return (
    <>
      <PageHeader
        eyebrow="People"
        title="Registry"
        lede="Everyone Nirmaan has worked with, one row per person. Search accepts the N1 ID, any old portal ID or enrolment number, a phone (own or guardian's), an email or a name."
      />

      <form className="mb-4 flex flex-wrap items-center gap-2" action="/people">
        <input name="q" defaultValue={q} placeholder="SAP-…, SHK-…, NSK/…, IH-…, N1-…, 98480…, name" className="h-9 w-[340px] rounded-[7px] border border-rule-strong bg-panel px-3 text-[13px] outline-none focus:border-brand" />
        <select name="program" defaultValue={program} className="h-9 rounded-[7px] border border-rule-strong bg-panel px-2 text-[13px]">
          <option value="">All programs</option>
          {PROGRAMS.map((p) => (
            <option key={p.code} value={p.code}>
              {p.shortName}
            </option>
          ))}
        </select>
        <select name="status" defaultValue={status} className="h-9 rounded-[7px] border border-rule-strong bg-panel px-2 text-[13px]">
          <option value="">Any status</option>
          {["applied", "active", "completed", "dropped", "placed", "left_job"].map((s) => (
            <option key={s} value={s}>
              {s.replace("_", " ")}
            </option>
          ))}
        </select>
        <label className="flex h-9 items-center gap-1.5 rounded-[7px] border border-rule-strong bg-panel px-2.5 text-[13px]">
          <input type="checkbox" name="multi" value="1" defaultChecked={multi} className="accent-brand" /> In 2+ programs
        </label>
        <button className={btnClass("primary")}>Apply</button>
        {(q || program || status || multi) && (
          <Link href="/people" className={btnClass("ghost")}>
            Clear
          </Link>
        )}
      </form>

      <Panel pad={false}>
        {searched ? (
          searched.length === 0 ? (
            <div className="p-6">
              <Empty title={`No one matches “${q}”`}>Check the spelling, or try a phone number or an old portal ID instead.</Empty>
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>N1 ID</th>
                  <th>Name</th>
                  <th>Matched on</th>
                  <th>Programs</th>
                  <th>Born</th>
                  <th>District</th>
                </tr>
              </thead>
              <tbody>
                {searched.map((h) =>
                  h.type === "person" ? (
                    <tr key={h.n1Id}>
                      <td>
                        <N1 id={h.n1Id} />
                      </td>
                      <td className="font-medium">{h.name}</td>
                      <td className="text-[12px] text-ink-2">{h.matchedOn}</td>
                      <td>
                        <span className="flex gap-1">
                          {h.programs.map((p) => (
                            <ProgramDot key={p} code={p} />
                          ))}
                        </span>
                      </td>
                      <td className="font-mono text-[12px]">{h.dob ?? "—"}</td>
                      <td>{districtLabel(h.district)}</td>
                    </tr>
                  ) : (
                    <tr key={h.id}>
                      <td className="font-mono text-[12px]">{h.id}</td>
                      <td colSpan={5}>
                        Batch · {h.course} at {h.site} (starts {h.startDate}) —{" "}
                        <Link className="text-brand underline" href={`/stats/batches/${h.id}`}>
                          open batch
                        </Link>
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </Table>
          )
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <th>N1 ID</th>
                  <th>Name</th>
                  <th>Age</th>
                  <th>Education</th>
                  <th>District</th>
                  <th>Mobile</th>
                  <th>Journey</th>
                  <th className="text-right">Records</th>
                </tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.n1_id}>
                    <td>
                      <N1 id={r.n1_id} />
                    </td>
                    <td className="font-medium">
                      <Link href={`/people/${r.n1_id}`} className="hover:underline">
                        {r.full_name}
                      </Link>
                      <span className="ml-1.5 text-[11px] text-muted">{r.gender}</span>
                    </td>
                    <td className="tabular">{ageOn(r.dob) ?? "—"}</td>
                    <td className="text-[12px] text-ink-2">{r.education_level ? EDUCATION_LABEL[r.education_level] : "—"}</td>
                    <td className="text-[12px]">{districtLabel(r.district)}</td>
                    <td className="font-mono text-[12px] text-ink-2">{maskPhone(r.phone)}</td>
                    <td>
                      <span className="flex flex-wrap items-center gap-1">
                        {(r.enr ?? []).map((e, i) => (
                          <span key={i} className="flex items-center gap-1">
                            {i > 0 && <span className="text-faint">›</span>}
                            <ProgramDot code={e.program} />
                            <StatusPill status={e.status} />
                          </span>
                        ))}
                      </span>
                    </td>
                    <td className={cx("text-right font-mono text-[12px]", r.sources > 1 ? "text-brand" : "text-muted")}>{r.sources}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <div className="flex items-center justify-between border-t border-rule px-4 py-3 text-[12px] text-muted">
              <span>
                {fmt((page - 1) * PAGE + 1)}–{fmt(Math.min(page * PAGE, total))} of {fmt(total)} people
              </span>
              <span className="flex gap-2">
                {page > 1 && (
                  <Link className={btnClass("secondary", "sm")} href={qs({ page: String(page - 1) })}>
                    ← Previous
                  </Link>
                )}
                {page * PAGE < total && (
                  <Link className={btnClass("secondary", "sm")} href={qs({ page: String(page + 1) })}>
                    Next →
                  </Link>
                )}
              </span>
            </div>
          </>
        )}
      </Panel>
    </>
  );
}
