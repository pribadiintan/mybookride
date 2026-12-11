import Link from "next/link";
import { and, desc, eq, inArray, notInArray, sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { PageHeader, Table, td, StatusBadge, btn, Pager } from "@/components/ui";
import { fmtDateTime, TRAVEL_LABEL } from "@/lib/format";
import { bookingDisplayStatus } from "@/lib/domain";

export const metadata = { title: "Booking saya" };
const ACTIVE = ["pending", "revise", "approved", "assigned", "in_use"];

export default async function MyBookings({ searchParams }: { searchParams: Promise<{ tab?: string; page?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const db = await getDb();
  const tab = sp.tab === "riwayat" ? "riwayat" : "aktif";
  const page = Math.max(1, Number(sp.page) || 1);
  const per = 25;
  const cond = and(eq(s.bookings.requesterId, user.id), tab === "aktif" ? inArray(s.bookings.status, ACTIVE) : notInArray(s.bookings.status, ACTIVE));
  const [rows, [{ c }]] = await Promise.all([
    db
      .select({ b: s.bookings, plate: s.vehicles.plate, driver: s.drivers.name })
      .from(s.bookings)
      .leftJoin(s.vehicles, eq(s.vehicles.id, s.bookings.vehicleId))
      .leftJoin(s.drivers, eq(s.drivers.id, s.bookings.driverId))
      .where(cond)
      .orderBy(tab === "aktif" ? s.bookings.startAt : desc(s.bookings.startAt))
      .limit(per)
      .offset((page - 1) * per),
    db.select({ c: sql<number>`count(*)::int` }).from(s.bookings).where(cond),
  ]);
  const now = new Date();
  return (
    <>
      <PageHeader title="Booking saya" actions={<Link href="/booking/baru" className={btn.primary}>+ Buat booking</Link>} />
      <div className="mb-4 flex gap-1 border-b border-slate-200">
        {[["aktif", "Aktif"], ["riwayat", "Riwayat"]].map(([k, l]) => (
          <Link key={k} href={`/booking?tab=${k}`} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === k ? "border-brand-700 text-brand-800" : "border-transparent text-slate-500"}`}>{l}</Link>
        ))}
      </div>
      <Table head={["Kode", "Tujuan", "Waktu", "Jenis", "Kendaraan / driver", "Status"]} empty={!rows.length}>
        {rows.map(({ b, plate, driver }) => (
          <tr key={b.id} className="hover:bg-slate-50">
            <td className={td}><Link className="font-medium text-brand-700 hover:underline" href={`/booking/${b.id}`}>{b.code}</Link></td>
            <td className={td}><div className="max-w-xs truncate">{b.destination}</div><div className="max-w-xs truncate text-xs text-slate-500">{b.purpose}</div></td>
            <td className={`${td} text-xs`}>{fmtDateTime(b.startAt)}<br />s/d {fmtDateTime(b.endAt)}</td>
            <td className={`${td} text-xs`}>{TRAVEL_LABEL[b.travelType]} · {b.passengers} org</td>
            <td className={`${td} text-xs`}>{plate || "-"}{driver ? <><br />{driver}</> : null}</td>
            <td className={td}><StatusBadge status={bookingDisplayStatus(b, now)} /></td>
          </tr>
        ))}
      </Table>
      <Pager page={page} pages={Math.ceil(c / per)} base={`/booking?tab=${tab}`} />
    </>
  );
}
