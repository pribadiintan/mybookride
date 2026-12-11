import { getSettings } from "@/lib/settings";
import { GaTabs } from "@/components/ga-tabs";
import { expireBackdated } from "@/lib/domain";
import Link from "next/link";
import { eq, inArray, and, isNotNull, or, ilike, gte, lt } from "drizzle-orm";
import { FilterBar, isDate } from "@/components/filter-bar";
import { requireRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { Table, td, Badge, btn, Alert, Field, input } from "@/components/ui";
import { fmtDateTime, TRAVEL_LABEL, DRIVE_LABEL, fromJkt, addDays } from "@/lib/format";
import { canShare } from "@/lib/assign";

export const metadata = { title: "Approval Admin GA" };

export default async function AssignList({ searchParams }: { searchParams: Promise<{ ok?: string; q?: string; dari?: string; sampai?: string; div?: string; mode?: string; gabung?: string }> }) {
  const sp = await searchParams;
  await requireRole("admin_ga");
  const db = await getDb();
  await expireBackdated();
  const settings = await getSettings();
  const rows = await db
    .select({ b: s.bookings, name: s.users.name, div: s.divisions.code })
    .from(s.bookings)
    .innerJoin(s.users, eq(s.users.id, s.bookings.requesterId))
    .innerJoin(s.divisions, eq(s.divisions.id, s.bookings.divisionId))
    .where(
      and(
        eq(s.bookings.status, "approved"),
        sp.q ? or(ilike(s.bookings.code, `%${sp.q}%`), ilike(s.users.name, `%${sp.q}%`), ilike(s.bookings.destination, `%${sp.q}%`)) : undefined,
        isDate(sp.dari) ? gte(s.bookings.startAt, fromJkt(sp.dari!)) : undefined,
        isDate(sp.sampai) ? lt(s.bookings.startAt, fromJkt(addDays(sp.sampai!, 1))) : undefined,
        sp.div ? eq(s.bookings.divisionId, Number(sp.div)) : undefined,
        sp.mode ? eq(s.bookings.driveMode, sp.mode) : undefined
      )
    )
    .orderBy(s.bookings.startAt);
  const divs = await db.select({ id: s.divisions.id, code: s.divisions.code, name: s.divisions.name }).from(s.divisions).orderBy(s.divisions.code);
  const cancelReq = await db
    .select({ b: s.bookings, name: s.users.name })
    .from(s.bookings)
    .innerJoin(s.users, eq(s.users.id, s.bookings.requesterId))
    .where(and(isNotNull(s.bookings.cancelRequestedAt), inArray(s.bookings.status, ["pending", "revise", "approved", "assigned"])))
    .orderBy(s.bookings.startAt);
  const others = await db
    .select({ id: s.bookings.id, destination: s.bookings.destination, startAt: s.bookings.startAt, endAt: s.bookings.endAt, passengers: s.bookings.passengers, driveMode: s.bookings.driveMode, travelType: s.bookings.travelType })
    .from(s.bookings)
    .where(and(inArray(s.bookings.status, ["approved", "assigned"])));
  const carpoolCount = (b: (typeof rows)[number]["b"]) =>
    others.filter((o) => o.id !== b.id && o.startAt.getTime() > Date.now() && canShare(b, o, settings.carpoolWindowMin)).length;
  const shown = sp.gabung === "ya" ? rows.filter((r) => carpoolCount(r.b) > 0) : rows;
  return (
    <>
      <GaTabs active="perjalanan" />
      {sp.ok && <div className="mb-4"><Alert tone="emerald">{sp.ok}. Pemohon sudah diberi notifikasi.</Alert></div>}
      {cancelReq.length > 0 && (
        <div className="mb-5 rounded-2xl border border-red-200 bg-red-50/60 p-4">
          <h2 className="mb-2 text-sm font-black text-red-800">Permintaan pembatalan dari pemohon ({cancelReq.length})</h2>
          <ul className="space-y-1.5 text-sm">
            {cancelReq.map(({ b, name }) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2">
                <span><b>{b.code}</b> · {name} · {b.destination} · {fmtDateTime(b.startAt)}{b.cancelRequestNote ? ` · “${b.cancelRequestNote}”` : ""}</span>
                <Link href={`/booking/${b.id}`} className={btn.small}>Tinjau & batalkan</Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <FilterBar action="/penugasan" active={!!(sp.q || sp.dari || sp.sampai || sp.div || sp.mode || sp.gabung)} cols="lg:grid-cols-[1.6fr_1fr_1fr_1fr_1fr_1fr_auto]">
        <Field label="Cari"><input name="q" defaultValue={sp.q} placeholder="Kode, pemohon, tujuan" className={input} /></Field>
        <Field label="Berangkat dari"><input type="date" name="dari" defaultValue={sp.dari} className={input} /></Field>
        <Field label="Sampai"><input type="date" name="sampai" defaultValue={sp.sampai} className={input} /></Field>
        <Field label="Divisi"><select name="div" defaultValue={sp.div || ""} className={input}><option value="">Semua</option>{divs.map((d) => <option key={d.id} value={d.id}>{d.code} · {d.name}</option>)}</select></Field>
        <Field label="Pengemudi"><select name="mode" defaultValue={sp.mode || ""} className={input}><option value="">Semua</option><option value="with_driver">Dengan driver</option><option value="self_drive">Setir sendiri</option></select></Field>
        <Field label="Gabung"><select name="gabung" defaultValue={sp.gabung || ""} className={input}><option value="">Semua</option><option value="ya">Bisa digabung</option></select></Field>
      </FilterBar>
      <p className="mb-2 text-sm text-slate-500">{shown.length} booking menunggu approval Admin GA</p>
      <Table head={["Berangkat", "Booking", "Pemohon", "Kebutuhan", "Saran", ""]} empty={!shown.length}>
        {shown.map(({ b, name, div }) => {
          const cp = carpoolCount(b);
          const soon = b.startAt.getTime() - Date.now() < 24 * 3600_000;
          return (
            <tr key={b.id}>
              <td className={`${td} text-xs`}>
                {fmtDateTime(b.startAt)}
                {soon && <div className="mt-1"><Badge tone="red">&lt; 24 jam</Badge></div>}
              </td>
              <td className={td}>
                <Link href={`/booking/${b.id}`} className="font-medium text-brand-700 hover:underline">{b.code}</Link>
                <div className="max-w-xs truncate text-xs text-slate-500">{b.destination}</div>
              </td>
              <td className={td}>{name}<div className="text-xs text-slate-500">{div}</div></td>
              <td className={`${td} text-xs`}>{b.passengers} orang · {DRIVE_LABEL[b.driveMode]}<br />{TRAVEL_LABEL[b.travelType]}</td>
              <td className={td}>{cp > 0 ? <Badge tone="sky">Bisa digabung ({cp})</Badge> : <span className="text-xs text-slate-400">-</span>}</td>
              <td className={td}><Link href={`/penugasan/${b.id}`} className={btn.small}>Proses</Link></td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}
