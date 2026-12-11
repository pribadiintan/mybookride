import Link from "next/link";
import { asc } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { PageHeader, Table, td, Badge, btn } from "@/components/ui";
import { SHIFT_LABEL, fmtDate, jktDate, addDays } from "@/lib/format";

export const metadata = { title: "Master driver" };

export default async function Drivers() {
  await requireRole("admin_ga");
  const db = await getDb();
  const rows = await db.select().from(s.drivers).orderBy(asc(s.drivers.name));
  const leaves = await db.select().from(s.driverLeaves);
  const today = jktDate();
  return (
    <>
      <PageHeader title="Driver" subtitle={`${rows.filter((d) => d.active).length} aktif dari ${rows.length}`} actions={<Link href="/master/driver/baru" className={btn.primary}>+ Tambah</Link>} />
      <Table head={["Nama", "No. HP", "SIM", "Shift", "Pool", "Cuti", "Status"]} empty={!rows.length}>
        {rows.map((d) => {
          const lv = leaves.filter((l) => l.driverId === d.id && l.endDate >= today);
          const simBad = d.licenseExpiry && d.licenseExpiry < today, simSoon = d.licenseExpiry && d.licenseExpiry < addDays(today, 30);
          return (
            <tr key={d.id} className="hover:bg-slate-50">
              <td className={td}><Link href={`/master/driver/${d.id}`} className="font-medium text-brand-700 hover:underline">{d.name}</Link><div className="text-xs text-slate-500">{d.empNo}</div></td>
              <td className={td}>{d.phone}</td>
              <td className={`${td} text-xs`}>{d.licenseType} · {d.licenseNo}<br />{simBad ? <Badge tone="red">SIM kedaluwarsa {fmtDate(d.licenseExpiry)}</Badge> : simSoon ? <Badge tone="amber">SIM s/d {fmtDate(d.licenseExpiry)}</Badge> : <span className="text-slate-500">s/d {fmtDate(d.licenseExpiry)}</span>}</td>
              <td className={`${td} text-xs`}>{SHIFT_LABEL[d.shift]}</td>
              <td className={`${td} text-xs`}>{d.pool}</td>
              <td className={`${td} text-xs`}>{lv.map((l) => <div key={l.id}>{l.reason}: {fmtDate(l.startDate)}–{fmtDate(l.endDate)}</div>)}{!lv.length && "-"}</td>
              <td className={td}><Badge tone={d.active ? "emerald" : "slate"}>{d.active ? "Aktif" : "Nonaktif"}</Badge></td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}
