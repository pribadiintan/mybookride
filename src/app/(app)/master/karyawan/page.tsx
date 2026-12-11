import Link from "next/link";
import { and, asc, eq, ilike, or, sql } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { PageHeader, Table, td, Badge, btn, input, Pager, Alert } from "@/components/ui";
import { EMP_ROLES, empRoleLabel } from "@/lib/format";

export const metadata = { title: "Employee" };

const roleCond = (k?: string) => {
  switch (k) {
    case "admin_ga": return sql`${s.users.roles} ? 'admin_ga'`;
    case "leader": return sql`${s.users.roles} ? 'leader' and not ${s.users.roles} ? 'admin_ga'`;
    case "driver": return sql`${s.users.roles} ? 'driver' and not ${s.users.roles} ? 'pemohon'`;
    case "pemohon": return sql`${s.users.roles} = '["pemohon"]'::jsonb`;
    default: return undefined;
  }
};

export default async function Employees({ searchParams }: { searchParams: Promise<{ q?: string; div?: string; role?: string; st?: string; page?: string; ok?: string }> }) {
  const sp = await searchParams;
  await requireRole("admin_ga");
  const db = await getDb();
  const divs = await db.select().from(s.divisions).orderBy(s.divisions.code);
  const per = 30;
  const page = Math.max(1, Number(sp.page) || 1);
  const cond = and(
    sp.q ? or(ilike(s.users.name, `%${sp.q}%`), ilike(s.users.email, `%${sp.q}%`), ilike(s.users.empNo, `%${sp.q}%`)) : undefined,
    sp.div ? eq(s.users.divisionId, Number(sp.div)) : undefined,
    roleCond(sp.role),
    sp.st === "aktif" ? eq(s.users.active, true) : sp.st === "nonaktif" ? eq(s.users.active, false) : undefined
  );
  const [rows, [{ c }]] = await Promise.all([
    db.select({ u: s.users, div: s.divisions.code }).from(s.users).leftJoin(s.divisions, eq(s.divisions.id, s.users.divisionId)).where(cond).orderBy(asc(s.users.name)).limit(per).offset((page - 1) * per),
    db.select({ c: sql<number>`count(*)::int` }).from(s.users).where(cond),
  ]);
  return (
    <>
      <PageHeader title="Employee" subtitle={`${c} employee`} actions={<><Link href="/master/karyawan/impor" className={btn.secondary}>Impor CSV</Link><Link href="/master/karyawan/baru" className={btn.primary}>+ Tambah</Link></>} />
      {sp.ok && <div className="mb-3"><Alert tone="emerald">{sp.ok}</Alert></div>}
      <form className="mb-3 grid gap-2 sm:grid-cols-5">
        <input name="q" defaultValue={sp.q} placeholder="Cari nama / email / NIK" className={`${input} sm:col-span-2`} />
        <select name="div" defaultValue={sp.div || ""} className={input}><option value="">Semua divisi</option>{divs.map((d) => <option key={d.id} value={d.id}>{d.code} · {d.name}</option>)}</select>
        <select name="role" defaultValue={sp.role || ""} className={input}><option value="">Semua role</option>{EMP_ROLES.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}</select>
        <div className="flex gap-2">
          <select name="st" defaultValue={sp.st || ""} className={input}><option value="">Semua status</option><option value="aktif">Aktif</option><option value="nonaktif">Nonaktif</option></select>
          <button className={btn.secondary}>Cari</button>
        </div>
      </form>
      <Table head={["Nama", "Email", "Divisi", "No. HP", "Role", "Status"]} empty={!rows.length}>
        {rows.map(({ u, div }) => (
          <tr key={u.id} className="hover:bg-slate-50">
            <td className={td}><Link href={`/master/karyawan/${u.id}`} className="font-medium text-brand-700 hover:underline">{u.name}</Link><div className="text-xs text-slate-500">{u.empNo} · {u.position}</div></td>
            <td className={`${td} text-xs`}>{u.email}</td>
            <td className={td}>{div}</td>
            <td className={`${td} text-xs`}>{u.phone}</td>
            <td className={td}><Badge tone="indigo">{empRoleLabel(u.roles)}</Badge></td>
            <td className={td}>{u.active ? <Badge tone="emerald">Aktif</Badge> : <span title={u.inactiveReason}><Badge tone="slate">Nonaktif · {u.inactiveReason.split(":")[0] || "-"}</Badge></span>}</td>
          </tr>
        ))}
      </Table>
      <Pager page={page} pages={Math.ceil(c / per)} base={`/master/karyawan?${new URLSearchParams(Object.entries({ q: sp.q, div: sp.div, role: sp.role, st: sp.st }).filter(([, v]) => v) as [string, string][])}`} />
    </>
  );
}
