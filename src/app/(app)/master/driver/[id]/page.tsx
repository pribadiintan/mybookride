import { notFound } from "next/navigation";
import { eq, desc } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { PageHeader, Card, Field, input, btn, Alert } from "@/components/ui";
import { fmtDate, jktDate, SHIFT_LABEL } from "@/lib/format";
import { saveDriver, addLeave, deleteLeave } from "../actions";

export default async function DriverEdit({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  await requireRole("admin_ga");
  const db = await getDb();
  const isNew = id === "baru";
  const [d] = isNew ? [undefined] : await db.select().from(s.drivers).where(eq(s.drivers.id, Number(id)));
  if (!isNew && !d) notFound();
  const leaves = d ? await db.select().from(s.driverLeaves).where(eq(s.driverLeaves.driverId, d.id)).orderBy(desc(s.driverLeaves.startDate)) : [];
  return (
    <>
      <PageHeader title={isNew ? "Tambah driver" : d!.name} />
      {sp.ok && <div className="mb-3"><Alert tone="emerald">Tersimpan.</Alert></div>}
      {sp.err && <div className="mb-3"><Alert tone="red">Nama dan nomor HP wajib diisi.</Alert></div>}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <form action={saveDriver} className="grid gap-3 sm:grid-cols-2">
            {d && <input type="hidden" name="id" value={d.id} />}
            <Field label="Nama"><input name="name" defaultValue={d?.name} className={input} /></Field>
            <Field label="No. pegawai"><input name="empNo" defaultValue={d?.empNo} className={input} /></Field>
            <Field label="No. HP"><input name="phone" defaultValue={d?.phone} className={input} /></Field>
            <Field label="Pool"><input name="pool" defaultValue={d?.pool ?? "Pool Kantor Pusat (Jakarta)"} className={input} /></Field>
            <Field label="No. SIM"><input name="licenseNo" defaultValue={d?.licenseNo} className={input} /></Field>
            <Field label="Golongan SIM"><select name="licenseType" defaultValue={d?.licenseType ?? "A"} className={input}><option>A</option><option>B1</option><option>B2</option></select></Field>
            <Field label="Masa berlaku SIM"><input type="date" name="licenseExpiry" defaultValue={d?.licenseExpiry ?? ""} className={input} /></Field>
            <Field label="Shift"><select name="shift" defaultValue={d?.shift ?? "pagi"} className={input}>{Object.entries(SHIFT_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={d?.active ?? true} /> Aktif</label>
            <div className="sm:col-span-2"><button className={btn.primary}>Simpan</button></div>
          </form>
        </Card>
        {d && (
          <Card title="Cuti / izin">
            <form action={addLeave} className="space-y-2">
              <input type="hidden" name="driverId" value={d.id} />
              <div className="grid grid-cols-2 gap-2">
                <input type="date" name="startDate" required defaultValue={jktDate()} className={input} />
                <input type="date" name="endDate" required defaultValue={jktDate()} className={input} />
              </div>
              <select name="reason" className={input}><option>Cuti tahunan</option><option>Sakit</option><option>Izin</option><option>Pelatihan</option></select>
              <button className={`${btn.secondary} w-full`}>Tambah</button>
            </form>
            <ul className="mt-3 divide-y divide-slate-100 text-sm">
              {leaves.map((l) => (
                <li key={l.id} className="flex items-center justify-between py-1.5">
                  <span>{l.reason}: {fmtDate(l.startDate)} – {fmtDate(l.endDate)}</span>
                  <form action={deleteLeave}><input type="hidden" name="id" value={l.id} /><button className="text-xs text-red-700 hover:underline">Hapus</button></form>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}
