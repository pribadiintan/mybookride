import Link from "next/link";
import { and, desc, eq, gte, ilike, inArray, lt, or, sql, type SQL } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { PageHeader, Table, td, StatusBadge, btn, Pager, input } from "@/components/ui";
import { fmtDateTime, TRAVEL_LABEL, STATUS_LABEL, fromJkt, addDays } from "@/lib/format";
import { bookingDisplayStatus } from "@/lib/domain";

export const metadata = { title: "Booking saya" };
const ACTIVE = ["pending", "revise", "approved", "assigned", "in_use"];
const STATUS_OPTS = ["pending", "approved", "revise", "assigned", "in_use", "overdue", "returned", "rejected", "cancelled"];

type SP = { q?: string; status?: string; dari?: string; sampai?: string; page?: string };

export default async function MyBookings({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const db = await getDb();
  const page = Math.max(1, Number(sp.page) || 1);
  const per = 25;
  const now = new Date();
  const isDate = (d?: string) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);

  const conds: (SQL | undefined)[] = [eq(s.bookings.requesterId, user.id)];
  const q = sp.q?.trim();
  if (q) conds.push(or(ilike(s.bookings.code, `%${q}%`), ilike(s.bookings.destination, `%${q}%`), ilike(s.bookings.purpose, `%${q}%`)));
  const st = sp.status || "";
  if (st === "aktif") conds.push(inArray(s.bookings.status, ACTIVE));
  else if (st === "overdue") conds.push(and(eq(s.bookings.status, "in_use"), lt(s.bookings.endAt, now)));
  else if (st === "in_use") conds.push(and(eq(s.bookings.status, "in_use"), gte(s.bookings.endAt, now)));
  else if (st) conds.push(eq(s.bookings.status, st));
  if (isDate(sp.dari)) conds.push(gte(s.bookings.startAt, fromJkt(sp.dari!)));
  if (isDate(sp.sampai)) conds.push(lt(s.bookings.startAt, fromJkt(addDays(sp.sampai!, 1))));
  const cond = and(...conds);

  const [rows, [{ c }]] = await Promise.all([
    db
      .select({ b: s.bookings, plate: s.vehicles.plate, driver: s.drivers.name })
      .from(s.bookings)
      .leftJoin(s.vehicles, eq(s.vehicles.id, s.bookings.vehicleId))
      .leftJoin(s.drivers, eq(s.drivers.id, s.bookings.driverId))
      .where(cond)
      .orderBy(desc(s.bookings.startAt))
      .limit(per)
      .offset((page - 1) * per),
    db.select({ c: sql<number>`count(*)::int` }).from(s.bookings).where(cond),
  ]);
  const filtered = !!(q || st || sp.dari || sp.sampai);
  const base = `/booking?${new URLSearchParams(Object.entries({ q, status: st, dari: sp.dari, sampai: sp.sampai }).filter(([, v]) => v) as [string, string][])}`;

  return (
    <>
      <PageHeader title="Booking saya" actions={<Link href="/booking/baru" className={btn.primary}>+ Buat booking</Link>} />
      <form action="/booking" className="mb-4 grid gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_3px_rgba(16,24,40,0.06)] sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr_auto]">
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-slate-600">Cari</span>
          <input name="q" defaultValue={q} placeholder="Kode booking, tujuan, atau keperluan" className={input} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-slate-600">Status</span>
          <select name="status" defaultValue={st} className={input}>
            <option value="">Semua status</option>
            <option value="aktif">Semua yang aktif</option>
            {STATUS_OPTS.map((k) => (
              <option key={k} value={k}>{STATUS_LABEL[k]}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-slate-600">Berangkat dari</span>
          <input type="date" name="dari" defaultValue={sp.dari} className={input} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-slate-600">Sampai</span>
          <input type="date" name="sampai" defaultValue={sp.sampai} className={input} />
        </label>
        <div className="flex items-end gap-2">
          <button className={btn.primary}>Terapkan</button>
          {filtered && <Link href="/booking" className={btn.secondary}>Reset</Link>}
        </div>
      </form>
      <p className="mb-2 text-sm text-slate-500">{c} booking{filtered ? " sesuai filter" : ""}</p>
      <Table head={["Kode", "Tujuan", "Waktu", "Jenis", "Kendaraan / driver", "Status"]} empty={!rows.length}>
        {rows.map(({ b, plate, driver }) => (
          <tr key={b.id} className="hover:bg-slate-50">
            <td className={td}><Link className="font-bold text-brand-700 hover:underline" href={`/booking/${b.id}`}>{b.code}</Link></td>
            <td className={td}><div className="max-w-xs truncate">{b.destination}</div><div className="max-w-xs truncate text-xs text-slate-500">{b.purpose}</div></td>
            <td className={`${td} text-xs`}>{fmtDateTime(b.startAt)}<br />s/d {fmtDateTime(b.endAt)}</td>
            <td className={`${td} text-xs`}>{TRAVEL_LABEL[b.travelType] || "Pulang Pergi"} · {b.passengers} org</td>
            <td className={`${td} text-xs`}>{plate || "-"}{driver ? <><br />{driver}</> : null}</td>
            <td className={td}><StatusBadge status={bookingDisplayStatus(b, now)} /></td>
          </tr>
        ))}
      </Table>
      <Pager page={page} pages={Math.ceil(c / per)} base={base} />
    </>
  );
}
