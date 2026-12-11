import Link from "next/link";
import { and, eq, inArray, lte } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { PageHeader, Table, td, Badge, btn, input, Alert } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Serah terima" };

export default async function Handover({ searchParams }: { searchParams: Promise<{ ok?: string; code?: string; q?: string }> }) {
  const sp = await searchParams;
  await requireRole("admin_ga");
  const db = await getDb();
  const now = new Date();
  const horizon = new Date(now.getTime() + 24 * 3600_000);
  const rows = await db
    .select({ b: s.bookings, plate: s.vehicles.plate, model: s.vehicles.model, token: s.vehicles.qrToken, name: s.users.name, driver: s.drivers.name })
    .from(s.bookings)
    .innerJoin(s.vehicles, eq(s.vehicles.id, s.bookings.vehicleId))
    .innerJoin(s.users, eq(s.users.id, s.bookings.requesterId))
    .leftJoin(s.drivers, eq(s.drivers.id, s.bookings.driverId))
    .where(and(inArray(s.bookings.status, ["assigned", "in_use"]), lte(s.bookings.startAt, horizon)))
    .orderBy(s.bookings.startAt);
  const out = rows.filter((r) => r.b.status === "assigned");
  const back = rows.filter((r) => r.b.status === "in_use").sort((a, b) => +a.b.endAt - +b.b.endAt);
  let found: { token: string } | undefined;
  if (sp.q) {
    const q = sp.q.trim().toUpperCase().replace(/\s+/g, " ");
    const vs = await db.select({ token: s.vehicles.qrToken, plate: s.vehicles.plate }).from(s.vehicles);
    found = vs.find((v) => v.token.toUpperCase() === q || v.plate.toUpperCase() === q);
  }
  return (
    <>
      <PageHeader title="Serah terima kendaraan" subtitle="Check-out dan check-in dilakukan driver (atau pemohon yang setir sendiri) dengan scan QR di kendaraan. Di sini Admin GA memantau dan bisa melakukannya manual bila diperlukan." />
      {sp.ok && <div className="mb-4"><Alert tone="emerald">{sp.code}: {sp.ok === "checkout" ? "kendaraan tercatat keluar" : "kendaraan tercatat kembali"}.</Alert></div>}
      <form className="mb-5 flex max-w-md gap-2">
        <input name="q" defaultValue={sp.q} placeholder="Plat nomor atau kode QR, mis. B 1234 ABC" className={input} />
        <button className={btn.secondary}>Buka</button>
      </form>
      {sp.q && (found ? <div className="mb-4"><Link className={btn.primary} href={`/scan/${found.token}`}>Buka halaman serah terima</Link></div> : <div className="mb-4"><Alert tone="red">Kendaraan tidak ditemukan.</Alert></div>)}

      <h2 className="mb-2 text-sm font-semibold text-slate-800">Akan keluar (24 jam ke depan) · {out.length}</h2>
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

      <h2 className="mb-2 mt-6 text-sm font-semibold text-slate-800">Sedang dipakai · {back.length}</h2>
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
    </>
  );
}
