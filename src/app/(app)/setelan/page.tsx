import { requireRole } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { PageHeader, Card, Field, input, btn, Alert } from "@/components/ui";
import { updateSettings } from "./actions";

export const metadata = { title: "Setup" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const sp = await searchParams;
  await requireRole("admin_ga");
  const st = await getSettings();
  return (
    <>
      <PageHeader title="Setup" />
      {sp.ok && <div className="mb-3"><Alert tone="emerald">Tersimpan.</Alert></div>}
      <div className="max-w-3xl">
        <Card title="Rules">
          <form action={updateSettings} className="grid gap-3 sm:grid-cols-2">
            <Field label="Nama perusahaan (di SPK)" className="sm:col-span-2"><input name="companyName" defaultValue={st.companyName} className={input} /></Field>
            <Field label="Gabung perjalanan: selisih jam berangkat & pulang maks. (menit)"><input name="carpoolWindowMin" type="number" defaultValue={st.carpoolWindowMin} className={input} /></Field>
            <Field label="Tandai approval terlambat setelah (hari)"><input name="staleApprovalDays" type="number" defaultValue={st.staleApprovalDays} className={input} /></Field>
            <Field label="Jam operasional mulai"><input name="operatingStart" type="time" defaultValue={st.operatingStart} className={input} /></Field>
            <Field label="Jam operasional selesai"><input name="operatingEnd" type="time" defaultValue={st.operatingEnd} className={input} /></Field>
            <Field label="Maksimal penumpang"><input name="maxPassengers" type="number" defaultValue={st.maxPassengers} className={input} /></Field>
            <Field label="Booking paling lambat (jam sebelum berangkat)"><input name="minLeadHours" type="number" defaultValue={st.minLeadHours} className={input} /></Field>
            <Field label="Pengingat dokumen (hari sebelum jatuh tempo)"><input name="docReminderDays" type="number" defaultValue={st.docReminderDays} className={input} /></Field>
            <Field label="Pengingat servis (km sebelum jatuh tempo)"><input name="serviceReminderKm" type="number" defaultValue={st.serviceReminderKm} className={input} /></Field>
            <Field label="Harga BBM per liter (Rp)"><input name="fuelPricePerLiter" type="number" defaultValue={st.fuelPricePerLiter} className={input} /></Field>
            <Field label="Patokan biaya per km (Rp)"><input name="costPerKmBenchmark" type="number" defaultValue={st.costPerKmBenchmark} className={input} /></Field>
            <Field label="Batas utilisasi rendah (%)"><input name="lowUtilizationPct" type="number" defaultValue={st.lowUtilizationPct} className={input} /></Field>
            <div className="space-y-2 text-sm sm:col-span-2">
              <label className="flex items-center gap-2"><input type="checkbox" name="requireRating" defaultChecked={st.requireRating} /> Wajib memberi penilaian sebelum booking berikutnya</label>
              <label className="flex items-center gap-2"><input type="checkbox" name="blockExpiredDocs" defaultChecked={st.blockExpiredDocs} /> Kendaraan dengan pajak/KIR kedaluwarsa tidak bisa ditugaskan</label>
            </div>
            <div className="sm:col-span-2"><button className={btn.primary}>Simpan</button></div>
          </form>
        </Card>
      </div>
    </>
  );
}
