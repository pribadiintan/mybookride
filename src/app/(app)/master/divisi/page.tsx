import { asc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { PageHeader, Table, td, btn, input, Alert } from "@/components/ui";

export const metadata = { title: "Divisi & Cost Center" };

async function saveDivision(fd: FormData) {
  "use server";
  await requireRole("admin_ga");
  const db = await getDb();
  const id = Number(fd.get("id") || 0);
  const v = { code: String(fd.get("code") || "").trim().toUpperCase(), name: String(fd.get("name") || "").trim(), costCenter: String(fd.get("costCenter") || "").trim(), monthlyBudget: Math.max(0, Number(fd.get("monthlyBudget") || 0)) };
  if (!v.code || !v.name) redirect("/master/divisi?err=" + encodeURIComponent("Kode dan nama divisi wajib diisi."));
  const [dup] = await db.select({ id: s.divisions.id }).from(s.divisions).where(eq(s.divisions.code, v.code));
  if (dup && dup.id !== id) redirect("/master/divisi?err=" + encodeURIComponent(`Kode ${v.code} sudah dipakai.`));
  if (id) await db.update(s.divisions).set(v).where(eq(s.divisions.id, id));
  else await db.insert(s.divisions).values(v);
  revalidatePath("/", "layout");
  redirect("/master/divisi?ok=" + encodeURIComponent(id ? "Divisi disimpan." : "Divisi ditambahkan."));
}

async function deleteDivision(fd: FormData) {
  "use server";
  await requireRole("admin_ga");
  const db = await getDb();
  const id = Number(fd.get("id"));
  const [[u], [b]] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(s.users).where(eq(s.users.divisionId, id)),
    db.select({ n: sql<number>`count(*)::int` }).from(s.bookings).where(eq(s.bookings.divisionId, id)),
  ]);
  if (u.n || b.n)
    redirect("/master/divisi?err=" + encodeURIComponent(`Divisi tidak bisa dihapus: masih dipakai ${u.n} employee dan ${b.n} booking. Pindahkan employee ke divisi lain dulu.`));
  await db.delete(s.approvalMatrix).where(eq(s.approvalMatrix.divisionId, id));
  await db.delete(s.divisions).where(eq(s.divisions.id, id));
  revalidatePath("/", "layout");
  redirect("/master/divisi?ok=" + encodeURIComponent("Divisi dihapus."));
}

export default async function Divisions({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  await requireRole("admin_ga");
  const db = await getDb();
  const rows = await db.select().from(s.divisions).orderBy(asc(s.divisions.code));
  const counts = await db.select({ d: s.users.divisionId, n: sql<number>`count(*)::int` }).from(s.users).groupBy(s.users.divisionId);
  const cnt = new Map(counts.map((c) => [c.d, c.n]));
  return (
    <>
      <PageHeader title="Divisi & Cost Center" />
      {sp.ok && <div className="mb-3"><Alert tone="emerald">{sp.ok}</Alert></div>}
      {sp.err && <div className="mb-3"><Alert tone="red">{sp.err}</Alert></div>}
      <Table head={["Kode", "Nama divisi", "Cost center", "Anggaran / bulan (Rp)", "Employee", ""]}>
        {[...rows, null].map((d) => (
          <tr key={d?.id ?? "new"} className={d ? "" : "bg-slate-50"}>
            <td className={td} colSpan={6}>
              <div className="flex items-center gap-2">
                <form action={saveDivision} className="grid flex-1 grid-cols-[100px_1fr_120px_180px_70px_auto] items-center gap-2">
                  {d && <input type="hidden" name="id" value={d.id} />}
                  <input name="code" defaultValue={d?.code} placeholder="Kode" required className={input} />
                  <input name="name" defaultValue={d?.name} placeholder={d ? "" : "Nama divisi baru"} required className={input} />
                  <input name="costCenter" defaultValue={d?.costCenter} placeholder="CC-xxx" className={input} />
                  <input name="monthlyBudget" type="number" min={0} defaultValue={d?.monthlyBudget ?? 0} className={input} />
                  <span className="text-right text-sm tabular-nums text-slate-600">{d ? cnt.get(d.id) ?? 0 : ""}</span>
                  <button className={d ? btn.small : btn.primary}>{d ? "Simpan" : "+ Tambah"}</button>
                </form>
                {d ? (
                  <form action={deleteDivision}>
                    <input type="hidden" name="id" value={d.id} />
                    <button className="rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50">Hapus</button>
                  </form>
                ) : <span className="w-[58px]" />}
              </div>
            </td>
          </tr>
        ))}
      </Table>
    </>
  );
}
