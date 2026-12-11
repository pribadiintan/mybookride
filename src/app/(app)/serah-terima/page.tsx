import { GaTabs } from "@/components/ga-tabs";
import Link from "next/link";
import { and, eq, inArray, lte, or, ilike, isNull } from "drizzle-orm";
import { FilterBar } from "@/components/filter-bar";
import { requireRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { Table, td, Badge, btn, input, Alert, Field } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Serah terima" };

export default async function Handover({ searchParams }: { searchParams: Promise<{ ok?: string; code?: string; q?: string; jenis?: string; driver?: string; hari?: string }> }) {
  const sp = await searchParams;
  await requireRole("admin_ga");
  const db = await getDb();
  const now = new Date();
  const hari = ["1", "3", "7"].includes(sp.hari || "") ? Number(sp.hari) : 1;
  const horizon = new Date(now.getTime() + hari * 24 * 3600_000);
  const qq = sp.q?.trim();
  const rows = await db
    .select({ b: s.bookings, plate: s.vehicles.plate, model: s.vehicles.model, token: s.vehicles.qrToken, name: s.users.name, driver: s.drivers.name })
    .from(s.bookings)
    .innerJoin(s.vehicles, eq(s.vehicles.id, s.bookings.vehicleId))
    .innerJoin(s.users, eq(s.users.id, s.bookings.requesterId))
    .leftJoin(s.drivers, eq(s.drivers.id, s.bookings.driverId))
    .where(
      and(
        inArray(s.bookings.status, ["assigned", "in_use"]),
        lte(s.bookings.startAt, horizon),
        qq ? or(ilike(s.vehicles.plate, `%${qq}%`), ilike(s.users.name, `%${qq}%`), ilike(s.bookings.destination, `%${qq}%`), ilike(s.bookings.code, `%${qq}%`)) : undefined,
        sp.driver === "self" ? isNull(s.bookings.driverId) : sp.driver ? eq(s.bookings.driverId, Number(sp.driver)) : undefined
      )
    )
    .orderBy(s.bookings.startAt);
  const showOut = !sp.jenis || sp.jenis === "keluar";
  const out = showOut ? rows.filter((r) => r.b.status === "assigned") : [];
  const back = sp.jenis === "keluar" ? [] : rows.filter((r) => r.b.status === "in_use" && (sp.jenis !== "terlambat" || r.b.endAt < now)).sort((a, b) => +a.b.endAt - +b.b.endAt);
  const driverList = await db.select({ id: s.drivers.id, name: s.drivers.name }).from(s.drivers).where(eq(s.drivers.active, true)).orderBy(s.drivers.name);
  let found: { token: string } | undefined;
  if (sp.q) {
    const q = sp.q.trim().toUpperCase().replace(/\s+/g, " ");
    const vs = await db.select({ token: s.vehicles.qrToken, plate: s.vehicles.plate }).from(s.vehicles);
    found = vs.find((v) => v.token.toUpperCase() === q || v.plate.toUpperCase() === q);
  }
  return (
    <>
      <GaTabs active="serah" />
      {sp.ok && <div className="mb-4"><Alert tone="emerald">{sp.code}: {sp.ok === "checkout" ? "kendaraan tercatat keluar" : "kendaraan tercatat kembali"}.</Alert></div>}
      <FilterBar action="/serah-terima" active={!!(sp.q || sp.jenis || sp.driver || sp.hari)} cols="lg:grid-cols-[1.6fr_1fr_1fr_1fr_auto]">
        <Field label="Cari"><input name="q" defaultValue={sp.q} placeholder="Plat, kode QR, pemohon, tujuan" className={input} /></Field>
        <Field label="Jenis"><select name="jenis" defaultValue={sp.jenis || ""} className={input}><option value="">Semua</option><option value="keluar">Akan keluar</option><option value="dipakai">Sedang dipakai</option><option value="terlambat">Terlambat kembali</option></select></Field>
        <Field label="Driver"><select name="driver" defaultValue={sp.driver || ""} className={input}><option value="">Semua</option><option value="self">Setir sendiri</option>{driverList.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
        <Field label="Akan keluar dalam"><select name="hari" defaultValue={String(hari)} className={input}><option value="1">24 jam</option><option value="3">3 hari</option><option value="7">7 hari</option></select></Field>
      </FilterBar>
      {found && <div className="mb-4"><Link className={btn.primary} href={`/scan/${found.token}`}>Buka halaman serah terima kendaraan ini</Link></div>}

      {showOut && (<>
      <h2 className="mb-2 text-sm font-semibold text-slate-800">Akan keluar ({hari === 1 ? "24 jam" : `${hari} hari`} ke depan) · {out.length}</h2>
      <Table head={["Jadwal", "Kendaraan", "Pemohon", "Driver", ""]} empty={!out.length}>
        {out.map(({ b, plate, model, token, name, driver }) => (
          <tr key={b.id}>
            <td className={`${td} text-xs`}>{fmtDateTime(b.startAt)}{b.startAt < now && <div className="mt-1"><Badge tone="amber">Sudah lewat jam berangkat</Badge></div>}</td>
            <td className={td}><b>{plate}</b><div className="text-xs text-slate-500">{model}</div></td>
            <td className={td}><Link className="text-brand-700 hover:underline" href={`/booking/${b.id}`}>{name}</Link><div className="text-xs text-slate-500">{b.destination}</div></td>
            <td className={td}>{driver || "Setir sendiri"}</td>
            <td className={td}><Link href={`/scan/${token}`} className={btn.small}>Check-out</Link></td>
          </tr>
        ))}
      </Table>

      </>)}
      {sp.jenis !== "keluar" && (<>
      <h2 className="mb-2 mt-6 text-sm font-semibold text-slate-800">{sp.jenis === "terlambat" ? "Terlambat kembali" : "Sedang dipakai"} · {back.length}</h2>
      <Table head={["Rencana kembali", "Kendaraan", "Pemohon", "Driver", ""]} empty={!back.length}>
        {back.map(({ b, plate, model, token, name, driver }) => {
          const late = b.endAt < now;
          return (
            <tr key={b.id} className={late ? "bg-red-50/50" : ""}>
              <td className={`${td} text-xs`}>{fmtDateTime(b.endAt)}{late && <div className="mt-1"><Badge tone="red">Terlambat {Math.round((now.getTime() - b.endAt.getTime()) / 3600000)} jam</Badge></div>}</td>
              <td className={td}><b>{plate}</b><div className="text-xs text-slate-500">{model}</div></td>
              <td className={td}><Link className="text-brand-700 hover:underline" href={`/booking/${b.id}`}>{name}</Link><div className="text-xs text-slate-500">{b.destination}</div></td>
              <td className={td}>{driver || "Setir sendiri"}</td>
              <td className={td}><Link href={`/scan/${token}`} className={btn.small}>Check-in</Link></td>
            </tr>
          );
        })}
      </Table>
      </>)}
    </>
  );
}
