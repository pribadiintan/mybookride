import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { eq, desc } from "drizzle-orm";
import QRCode from "qrcode";
import { requireRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { PageHeader, Card, Field, input, btn, Alert } from "@/components/ui";
import { fmtDate, rupiah } from "@/lib/format";
import { saveVehicle } from "../actions";
import { PrintButton } from "@/components/print-button";

export default async function VehicleEdit({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  await requireRole("admin_ga");
  const db = await getDb();
  const isNew = id === "baru";
  const [v] = isNew ? [undefined] : await db.select().from(s.vehicles).where(eq(s.vehicles.id, Number(id)));
  if (!isNew && !v) notFound();
  const h = await headers();
  const base = `${h.get("x-forwarded-proto") || "https"}://${h.get("host")}`;
  const qr = v ? await QRCode.toDataURL(`${base}/scan/${v.qrToken}`, { margin: 1, width: 220 }) : null;
  const maint = v ? await db.select().from(s.maintenance).where(eq(s.maintenance.vehicleId, v.id)).orderBy(desc(s.maintenance.startDate)).limit(8) : [];
  const d = v || ({ seats: 7, year: 2024, transmission: "M/T", refKmPerLiter: 11, active: true, odometer: 0, monthlyFixedCost: 0, pool: "Pool Kantor Pusat (Jakarta)", type: "MPV" } as Partial<NonNullable<typeof v>>);
  const F = ({ name, label, type = "text", ...rest }: { name: keyof NonNullable<typeof v>; label: string; type?: string; step?: string }) => (
    <Field label={label}>
      <input name={name} type={type} defaultValue={(d[name] as string | number | undefined) ?? ""} className={input} {...rest} />
    </Field>
  );
  return (
    <>
      <PageHeader title={isNew ? "Tambah kendaraan" : `${v!.plate}`} subtitle={v ? `${v.brand} ${v.model}` : undefined} />
      {sp.ok && <div className="mb-3"><Alert tone="emerald">Tersimpan.</Alert></div>}
      {sp.err && <div className="mb-3"><Alert tone="red">Plat, merek, dan model wajib diisi.</Alert></div>}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <form action={saveVehicle} className="grid gap-3 sm:grid-cols-3">
            {v && <input type="hidden" name="id" value={v.id} />}
            <F name="plate" label="Plat nomor" />
            <F name="brand" label="Merek" />
            <F name="model" label="Model" />
            <Field label="Tipe">
              <select name="type" defaultValue={d.type} className={input}>{["MPV", "SUV", "Hatchback", "Sedan", "Pikap", "Minibus"].map((t) => <option key={t}>{t}</option>)}</select>
            </Field>
            <F name="seats" label="Kursi" type="number" />
            <F name="color" label="Warna" />
            <F name="year" label="Tahun" type="number" />
            <Field label="Transmisi"><select name="transmission" defaultValue={d.transmission} className={input}><option>M/T</option><option>A/T</option></select></Field>
            <F name="pool" label="Pool" />
            <F name="chassisNo" label="No. rangka" />
            <F name="engineNo" label="No. mesin" />
            <F name="bpkbNo" label="No. BPKB" />
            <F name="odometer" label="Odometer (km)" type="number" />
            <F name="refKmPerLiter" label="Standar konsumsi (km/L)" type="number" step="0.1" />
            <F name="monthlyFixedCost" label="Biaya tetap/bulan (sewa/penyusutan)" type="number" />
            <F name="taxDue" label="Jatuh tempo pajak" type="date" />
            <F name="tax5Due" label="Jatuh tempo pajak 5 tahunan" type="date" />
            <F name="kirDue" label="Jatuh tempo KIR (jika wajib)" type="date" />
            <F name="serviceDueDate" label="Servis berikutnya (tanggal)" type="date" />
            <F name="serviceDueKm" label="Servis berikutnya (km)" type="number" />
            <Field label="Status"><label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={d.active} /> Aktif (bisa dipesan)</label></Field>
            <Field label="Catatan" className="sm:col-span-3"><input name="notes" defaultValue={d.notes ?? ""} className={input} /></Field>
            <div className="sm:col-span-3"><button className={btn.primary}>Simpan</button></div>
          </form>
        </Card>
        {v && (
          <div className="space-y-4">
            <Card title="QR kendaraan">
              <div className="text-center">
                <img src={qr!} alt={`QR ${v.plate}`} className="mx-auto h-44 w-44" />
                <div className="mt-1 text-lg font-semibold">{v.plate}</div>
                <div className="text-xs text-slate-500">Tempel di kaca/dashboard. Scan untuk serah terima.</div>
                <div className="no-print mt-3"><PrintButton label="Cetak QR" /></div>
              </div>
            </Card>
            <Card title="Riwayat perawatan">
              <ul className="space-y-1 text-xs text-slate-600">
                {maint.map((m) => <li key={m.id}>{fmtDate(m.startDate)} · {m.type} · {rupiah(m.cost)} · {m.status}</li>)}
                {!maint.length && <li>Belum ada.</li>}
              </ul>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
