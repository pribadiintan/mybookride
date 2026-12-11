import Link from "next/link";
import { and, desc, eq, gte, ilike, lt, or } from "drizzle-orm";
import { requireUser, hasRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { PageHeader, Table, td, Badge, btn, input, Field } from "@/components/ui";
import { fmtDateTime, rupiah, fromJkt, addDays } from "@/lib/format";

export const metadata = { title: "Laporan insiden" };
const SEV_TONE: Record<string, string> = { ringan: "slate", sedang: "amber", berat: "red" };

export default async function Incidents({ searchParams }: { searchParams: Promise<{ q?: string; jenis?: string; tingkat?: string; status?: string; dari?: string; sampai?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const db = await getDb();
  const all = hasRole(user, "admin_ga");
  const q = db
    .select({ i: s.incidents, plate: s.vehicles.plate, reporter: s.users.name, code: s.bookings.code })
    .from(s.incidents)
    .innerJoin(s.vehicles, eq(s.vehicles.id, s.incidents.vehicleId))
    .innerJoin(s.users, eq(s.users.id, s.incidents.reportedById))
    .leftJoin(s.bookings, eq(s.bookings.id, s.incidents.bookingId));
  const isDate = (x?: string) => /^\d{4}-\d{2}-\d{2}$/.test(x || "");
  const cond = and(
    all ? undefined : eq(s.incidents.reportedById, user.id),
    sp.q ? or(ilike(s.vehicles.plate, `%${sp.q}%`), ilike(s.incidents.description, `%${sp.q}%`), ilike(s.users.name, `%${sp.q}%`), ilike(s.bookings.code, `%${sp.q}%`)) : undefined,
    sp.jenis ? eq(s.incidents.type, sp.jenis) : undefined,
    sp.tingkat ? eq(s.incidents.severity, sp.tingkat) : undefined,
    sp.status ? eq(s.incidents.status, sp.status) : undefined,
    isDate(sp.dari) ? gte(s.incidents.occurredAt, fromJkt(sp.dari!)) : undefined,
    isDate(sp.sampai) ? lt(s.incidents.occurredAt, fromJkt(addDays(sp.sampai!, 1))) : undefined
  );
  const rows = await q.where(cond).orderBy(desc(s.incidents.occurredAt)).limit(300);
  const filtered = Object.values(sp).some(Boolean);
  return (
    <>
      <PageHeader title="Laporan insiden" actions={<Link href="/insiden/baru" className={btn.primary}>+ Laporkan insiden</Link>} />
      <form className="mb-4 grid gap-2 rounded-2xl border border-slate-200/80 bg-white p-4 sm:grid-cols-3 lg:grid-cols-[1.6fr_1fr_1fr_1fr_1fr_1fr_auto_auto] lg:items-end">
        <Field label="Cari"><input name="q" defaultValue={sp.q} placeholder={all ? "Plat, uraian, pelapor, kode booking" : "Plat, uraian, kode booking"} className={input} /></Field>
        <Field label="Jenis"><select name="jenis" defaultValue={sp.jenis || ""} className={input}><option value="">Semua</option>{["kerusakan", "kecelakaan", "kehilangan", "lainnya"].map((x) => <option key={x} value={x} className="capitalize">{x[0].toUpperCase() + x.slice(1)}</option>)}</select></Field>
        <Field label="Tingkat"><select name="tingkat" defaultValue={sp.tingkat || ""} className={input}><option value="">Semua</option><option value="ringan">Ringan</option><option value="sedang">Sedang</option><option value="berat">Berat</option></select></Field>
        <Field label="Status"><select name="status" defaultValue={sp.status || ""} className={input}><option value="">Semua</option><option value="open">Terbuka</option><option value="resolved">Selesai</option></select></Field>
        <Field label="Dari"><input type="date" name="dari" defaultValue={sp.dari} className={input} /></Field>
        <Field label="Sampai"><input type="date" name="sampai" defaultValue={sp.sampai} className={input} /></Field>
        <button className={btn.primary}>Terapkan</button>
        {filtered ? <Link href="/insiden" className={btn.secondary}>Reset</Link> : <span />}
      </form>
      <p className="mb-2 text-sm text-slate-500">{rows.length}{rows.length === 300 ? "+" : ""} laporan</p>
      <Table head={["Waktu", "Kendaraan", "Jenis", "Uraian", "Pelapor", "Biaya perbaikan", "Status"]} empty={!rows.length}>
        {rows.map(({ i, plate, reporter, code }) => (
          <tr key={i.id}>
            <td className={`${td} text-xs`}>{fmtDateTime(i.occurredAt)}</td>
            <td className={td}>{plate}{code && <div className="text-xs text-slate-500">{code}</div>}</td>
            <td className={td}><span className="capitalize">{i.type}</span> <Badge tone={SEV_TONE[i.severity]}>{i.severity}</Badge></td>
            <td className={td}><Link href={`/insiden/${i.id}`} className="block max-w-xs truncate text-brand-700 hover:underline">{i.description}</Link></td>
            <td className={td}>{reporter}</td>
            <td className={td}>{i.repairCost ? rupiah(i.repairCost) : "-"}</td>
            <td className={td}><Badge tone={i.status === "open" ? "amber" : "emerald"}>{i.status === "open" ? "Terbuka" : "Selesai"}</Badge></td>
          </tr>
        ))}
      </Table>
    </>
  );
}
