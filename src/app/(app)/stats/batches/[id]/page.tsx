import Link from "next/link";
import { notFound } from "next/navigation";
import { sql } from "drizzle-orm";
import { rows } from "@/db/client";
import { requireStaff, canSeePII, canEdit } from "@/lib/session";
import { programName } from "@/lib/programs";
import { districtLabel } from "@/lib/normalize";
import { Pagination, getPaging } from "@/components/ui/pagination";
import { PageHeader, Panel, Stat, Table, N1, StatusPill, Chip, fmt, pct, btnClass } from "@/components/ui/kit";
import { Composer } from "@/components/messaging/composer";

export default async function BatchPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { page, size, offset } = getPaging(await searchParams);
  const staff = await requireStaff();
  const { id } = await params;
  const [b] = await rows<{ id: string; program: string; course: string; start_date: string; end_date: string; capacity: number; status: string; site: string; district: string | null }>(sql`
    SELECT b.*, s.name AS site, s.district FROM batches b JOIN sites s ON s.id = b.site_id WHERE b.id = ${decodeURIComponent(id)}`);
  if (!b) notFound();
  const roster = await rows<{ n1_id: string; full_name: string; gender: string | null; status: string; ref: string; details: Record<string, unknown>; later: string | null }>(sql`
    SELECT e.n1_id, p.full_name, p.gender, e.status, e.ref, e.details,
      (SELECT string_agg(DISTINCT x.program || ':' || x.status, ',') FROM enrollments x WHERE x.n1_id = e.n1_id AND x.program = 'HIRING') AS later
    FROM enrollments e JOIN persons p ON p.n1_id = e.n1_id WHERE e.batch_id = ${b.id} ORDER BY p.full_name`);
  const count = (s: string[]) => roster.filter((r) => s.includes(r.status)).length;
  const certified = roster.filter((r) => r.details.certified === true || r.details.certificate).length;
  const placed = roster.filter((r) => r.status === "placed" || r.later?.includes("placed") || r.later?.includes("left_job")).length;
  const pii = canSeePII(staff);

  return (
    <>
      <PageHeader
        eyebrow={`Batch · ${programName(b.program)}`}
        title={b.course}
        lede={`${b.site}, ${districtLabel(b.district)} · ${b.start_date} → ${b.end_date} · ${b.id}`}
        actions={
          <>
            {pii && canEdit(staff) && roster.length > 0 && (
              <Composer label={`batch ${b.id} (${roster.length})`} n1Ids={roster.map((r) => r.n1_id)} trigger={<button className={btnClass("primary")}>Message batch</button>} />
            )}
            <Link href={`/stats?program=${b.program}`} className={btnClass("secondary")}>
              ← Stats
            </Link>
          </>
        }
      />
      <Panel className="mb-6" pad={false}>
        <div className="grid grid-cols-2 md:grid-cols-5 md:divide-x md:divide-rule">
          <div className="p-5">
            <Stat label="Seats filled" value={`${roster.length}/${b.capacity}`} sub={pct(roster.length / b.capacity) + " full"} />
          </div>
          <div className="p-5">
            <Stat label="Completed" value={fmt(count(["completed", "placed"]))} />
          </div>
          <div className="p-5">
            <Stat label="Dropped out" value={fmt(count(["dropped"]))} />
          </div>
          <div className="p-5">
            <Stat label="Certified" value={fmt(certified)} />
          </div>
          <div className="p-5">
            <Stat label="Got a job later" value={fmt(placed)} sub="via Impact Hiring or the program" accent="var(--color-brand)" />
          </div>
        </div>
      </Panel>
      {pii && (
        <Panel pad={false}>
          <Table>
            <thead>
              <tr>
                <th>N1 ID</th>
                <th>Name</th>
                <th>Enrolment no.</th>
                <th>Attendance</th>
                <th>Status</th>
                <th>After the course</th>
              </tr>
            </thead>
            <tbody>
              {roster.slice(offset, offset + size).map((r) => (
                <tr key={r.n1_id + r.ref}>
                  <td>
                    <N1 id={r.n1_id} />
                  </td>
                  <td className="font-medium">
                    {r.full_name} <span className="text-[11px] text-muted">{r.gender}</span>
                  </td>
                  <td className="font-mono text-[12px]">{r.ref}</td>
                  <td className="font-mono text-[12px]">{typeof r.details.attendancePct === "number" ? `${r.details.attendancePct}%` : "—"}</td>
                  <td>
                    <StatusPill status={r.status} />
                    {(r.details.certified === true || !!r.details.certificate) && (
                      <Chip className="ml-1" tone="brand">
                        Certified
                      </Chip>
                    )}
                  </td>
                  <td className="text-[12px] text-ink-2">{r.later ? r.later.replace("HIRING:", "Impact Hiring: ").replace("left_job", "placed, later left").replace("active", "seeking a job") : "—"}</td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pagination path={`/stats/batches/${b.id}`} page={page} size={size} total={roster.length} />
        </Panel>
      )}
    </>
  );
}
