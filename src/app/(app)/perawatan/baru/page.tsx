import Link from "next/link";
import { eq } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { PageHeader, Card, Field, input, btn, Alert } from "@/components/ui";
import { jktDate, addDays } from "@/lib/format";
import { scheduleMaintenance } from "../actions";
import { MAINT_TYPE } from "../types";

export const metadata = { title: "Jadwalkan perawatan" };

export default async function NewMaintenance({ searchParams }: { searchParams: Promise<{ err?: string; v?: string }> }) {
  const sp = await searchParams;
  await requireRole("admin_ga");
  const db = await getDb();
  const vehicles = await db.select().from(s.vehicles).where(eq(s.vehicles.active, true)).orderBy(s.vehicles.plate);
  const today = jktDate();
  return (
    <>
      <PageHeader title="Jadwalkan perawatan" actions={<Link href="/perawatan" className={btn.secondary}>Kembali</Link>} />
      {sp.err && <div className="mb-3"><Alert tone="red">Periksa kembali isian jadwal.</Alert></div>}
      <Card className="max-w-2xl">
        <form action={scheduleMaintenance} className="grid gap-3 sm:grid-cols-2">
          <Field label="Kendaraan" className="sm:col-span-2">
            <select name="vehicleId" required defaultValue={sp.v || ""} className={input}>
              <option value="">Pilih kendaraan</option>
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.plate} · {v.brand} {v.model}</option>)}
            </select>
          </Field>
          <Field label="Jenis"><select name="type" className={input}>{Object.entries(MAINT_TYPE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Status" hint="Terjadwal: belum masuk bengkel (otomatis jadi Di bengkel pada tanggal mulai). Di bengkel: sedang dikerjakan. Selesai: hanya mencatat pekerjaan yang sudah lewat.">
            <select name="status" defaultValue="scheduled" className={input}>
              <option value="scheduled">Terjadwal</option>
              <option value="in_progress">Di bengkel</option>
              <option value="done">Selesai</option>
            </select>
          </Field>
          <Field label="Mulai"><input type="date" name="startDate" required defaultValue={addDays(today, 1)} className={input} /></Field>
          <Field label="Selesai"><input type="date" name="endDate" required defaultValue={addDays(today, 1)} className={input} /></Field>
          <Field label="Biaya (Rp)" hint="Perkiraan; biaya akhir diisi saat ditandai selesai."><input type="number" name="cost" min={0} className={input} /></Field>
          <Field label="Bengkel / vendor"><input name="vendor" className={input} /></Field>
          <Field label="Catatan" className="sm:col-span-2"><input name="note" className={input} /></Field>
          <div className="sm:col-span-2"><button className={btn.primary}>Simpan & blokir booking</button></div>
        </form>
      </Card>
    </>
  );
}
