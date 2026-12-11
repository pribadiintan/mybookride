import { asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { PageHeader, Table, td, btn, input } from "@/components/ui";

export const metadata = { title: "Divisi & cost center" };

async function saveDivision(fd: FormData) {
  "use server";
  await requireRole("super_admin");
  const db = await getDb();
  const id = Number(fd.get("id") || 0);
  const v = { code: String(fd.get("code") || "").trim(), name: String(fd.get("name") || "").trim(), costCenter: String(fd.get("costCenter") || "").trim(), monthlyBudget: Math.max(0, Number(fd.get("monthlyBudget") || 0)) };
  if (!v.code || !v.name) return;
  if (id) await db.update(s.divisions).set(v).where(eq(s.divisions.id, id));
  else await db.insert(s.divisions).values(v);
  revalidatePath("/", "layout");
}

export default async function Divisions() {
  await requireRole("super_admin");
  const db = await getDb();
  const rows = await db.select().from(s.divisions).orderBy(asc(s.divisions.code));
  return (
    <>
      <PageHeader title="Divisi & cost center" subtitle="Anggaran bulanan dipakai dashboard manajemen untuk membandingkan realisasi biaya kendaraan." />
      <Table head={["Kode", "Nama divisi", "Cost center", "Anggaran kendaraan / bulan (Rp)", ""]}>
        {[...rows, null].map((d, i) => (
          <tr key={d?.id ?? "new"}>
            <td className={td} colSpan={5}>
              <form action={saveDivision} className="grid grid-cols-[100px_1fr_120px_200px_auto] items-center gap-2">
                {d && <input type="hidden" name="id" value={d.id} />}
                <input name="code" defaultValue={d?.code} placeholder="Kode" className={input} />
                <input name="name" defaultValue={d?.name} placeholder={i === rows.length ? "Divisi baru" : ""} className={input} />
                <input name="costCenter" defaultValue={d?.costCenter} placeholder="CC-xxx" className={input} />
                <input name="monthlyBudget" type="number" defaultValue={d?.monthlyBudget} className={input} />
                <button className={btn.small}>{d ? "Simpan" : "Tambah"}</button>
              </form>
            </td>
          </tr>
        ))}
      </Table>
    </>
  );
}
