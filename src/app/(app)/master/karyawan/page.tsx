import Link from "next/link";
import { and, asc, eq, ilike, or, sql } from "drizzle-orm";
import { requireRole, canSeePrivate } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { PageHeader, Table, td, Badge, btn, input, Pager } from "@/components/ui";
import { ROLE_LABEL, maskPhone } from "@/lib/format";

export const metadata = { title: "Karyawan" };

export default async function Employees({ searchParams }: { searchParams: Promise<{ q?: string; div?: string; role?: string; page?: string }> }) {
  const sp = await searchParams;
  const me = await requireRole("admin_ga", "super_admin");
  const db = await getDb();
  const divs = await db.select().from(s.divisions).orderBy(s.divisions.code);
  const per = 30;
  const page = Math.max(1, Number(sp.page) || 1);
  const cond = and(
    sp.q ? or(ilike(s.users.name, `%${sp.q}%`), ilike(s.users.email, `%${sp.q}%`), ilike(s.users.empNo, `%${sp.q}%`)) : undefined,
    sp.div ? eq(s.users.divisionId, Number(sp.div)) : undefined,
    sp.role ? sql`${s.users.roles} ? ${sp.role}` : undefined
  );
  const [rows, [{ c }]] = await Promise.all([
    db.select({ u: s.users, div: s.divisions.code }).from(s.users).leftJoin(s.divisions, eq(s.divisions.id, s.users.divisionId)).where(cond).orderBy(asc(s.users.name)).limit(per).offset((page - 1) * per),
    db.select({ c: sql<number>`count(*)::int` }).from(s.users).where(cond),
  ]);
  const priv = canSeePrivate(me);
  return (
    <>
      <PageHeader title="Karyawan" subtitle={`${c} pengguna${priv ? "" : ". Nomor HP dan SIM disamarkan; hanya Admin GA yang melihat data lengkap."}`} actions={<><Link href="/master/karyawan/impor" className={btn.secondary}>Impor CSV</Link><Link href="/master/karyawan/baru" className={btn.primary}>+ Tambah</Link></>} />
      <form className="mb-3 grid gap-2 sm:grid-cols-4">
        <input name="q" defaultValue={sp.q} placeholder="Cari nama / email / NIK" className={`${input} sm:col-span-2`} />
        <select name="div" defaultValue={sp.div || ""} className={input}><option value="">Semua divisi</option>{divs.map((d) => <option key={d.id} value={d.id}>{d.code} · {d.name}</option>)}</select>
        <div className="flex gap-2">
          <select name="role" defaultValue={sp.role || ""} className={input}><option value="">Semua peran</option>{Object.entries(ROLE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <button className={btn.secondary}>Cari</button>
        </div>
      </form>
      <Table head={["Nama", "Email", "Divisi", "No. HP", "SIM / setir sendiri", "Peran", "Status"]} empty={!rows.length}>
        {rows.map(({ u, div }) => (
          <tr key={u.id} className="hover:bg-slate-50">
            <td className={td}><Link href={`/master/karyawan/${u.id}`} className="font-medium text-teal-700 hover:underline">{u.name}</Link><div className="text-xs text-slate-500">{u.empNo} · {u.position}</div></td>
            <td className={`${td} text-xs`}>{u.email}</td>
            <td className={td}>{div}</td>
            <td className={`${td} text-xs`}>{priv ? u.phone : maskPhone(u.phone)}</td>
            <td className={`${td} text-xs`}>{u.licenseNo ? (priv ? u.licenseNo : "Terdaftar") : "-"} · {u.selfDriveAllowed ? "Boleh" : "Tidak"}</td>
            <td className={td}><div className="flex flex-wrap gap-1">{u.roles.filter((r) => r !== "pemohon").map((r) => <Badge key={r} tone="indigo">{ROLE_LABEL[r]}</Badge>)}</div></td>
            <td className={td}><Badge tone={u.active ? "emerald" : "slate"}>{u.active ? "Aktif" : "Nonaktif"}</Badge></td>
          </tr>
        ))}
      </Table>
      <Pager page={page} pages={Math.ceil(c / per)} base={`/master/karyawan?${new URLSearchParams(Object.entries({ q: sp.q, div: sp.div, role: sp.role }).filter(([, v]) => v) as [string, string][])}`} />
    </>
  );
}
