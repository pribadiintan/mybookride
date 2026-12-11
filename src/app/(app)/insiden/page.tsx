import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { requireUser, hasRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { PageHeader, Table, td, Badge, btn } from "@/components/ui";
import { fmtDateTime, rupiah } from "@/lib/format";

export const metadata = { title: "Laporan insiden" };
const SEV_TONE: Record<string, string> = { ringan: "slate", sedang: "amber", berat: "red" };

export default async function Incidents() {
  const user = await requireUser();
  const db = await getDb();
  const all = hasRole(user, "admin_ga", "manajemen");
  const q = db
    .select({ i: s.incidents, plate: s.vehicles.plate, reporter: s.users.name, code: s.bookings.code })
    .from(s.incidents)
    .innerJoin(s.vehicles, eq(s.vehicles.id, s.incidents.vehicleId))
    .innerJoin(s.users, eq(s.users.id, s.incidents.reportedById))
    .leftJoin(s.bookings, eq(s.bookings.id, s.incidents.bookingId));
  const rows = await (all ? q : q.where(eq(s.incidents.reportedById, user.id))).orderBy(desc(s.incidents.occurredAt)).limit(200);
  return (
    <>
      <PageHeader title="Laporan insiden" subtitle={all ? "Semua laporan kerusakan, kecelakaan, dan kejadian lain." : "Laporan yang Anda kirim."} actions={<Link href="/insiden/baru" className={btn.primary}>+ Laporkan insiden</Link>} />
      <Table head={["Waktu", "Kendaraan", "Jenis", "Uraian", "Pelapor", "Biaya perbaikan", "Status"]} empty={!rows.length}>
        {rows.map(({ i, plate, reporter, code }) => (
          <tr key={i.id}>
            <td className={`${td} text-xs`}>{fmtDateTime(i.occurredAt)}</td>
            <td className={td}>{plate}{code && <div className="text-xs text-slate-500">{code}</div>}</td>
            <td className={td}><span className="capitalize">{i.type}</span> <Badge tone={SEV_TONE[i.severity]}>{i.severity}</Badge></td>
            <td className={td}><Link href={`/insiden/${i.id}`} className="block max-w-xs truncate text-teal-700 hover:underline">{i.description}</Link></td>
            <td className={td}>{reporter}</td>
            <td className={td}>{i.repairCost ? rupiah(i.repairCost) : "-"}</td>
            <td className={td}><Badge tone={i.status === "open" ? "amber" : "emerald"}>{i.status === "open" ? "Terbuka" : "Selesai"}</Badge></td>
          </tr>
        ))}
      </Table>
    </>
  );
}
