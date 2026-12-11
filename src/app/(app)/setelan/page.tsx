import { asc } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { getSettings } from "@/lib/settings";
import { PageHeader, Card, Field, input, btn, Alert, Table, td } from "@/components/ui";
import { ROLE_LABEL } from "@/lib/format";
import { updateSettings, updateMatrix, resetDemo } from "./actions";

export const metadata = { title: "Setelan" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  await requireRole("super_admin");
  const st = await getSettings();
  const db = await getDb();
  const divs = await db.select().from(s.divisions).orderBy(asc(s.divisions.code));
  const matrix = await db.select().from(s.approvalMatrix);
  const users = (await db.select({ id: s.users.id, name: s.users.name, roles: s.users.roles, active: s.users.active }).from(s.users).orderBy(asc(s.users.name))).filter(
    (u) => u.active && u.roles.some((r) => ["leader", "leader_admin", "manajemen"].includes(r))
  );
  const levels = [1, 2, 3];
  return (
    <>
      <PageHeader title="Setelan aplikasi" subtitle="Atur aturan booking, approval, dan pengingat. Perubahan langsung berlaku untuk pengajuan baru." />
      {sp.ok && <div className="mb-3"><Alert tone="emerald">Setelan tersimpan.</Alert></div>}
      {sp.err && <div className="mb-3"><Alert tone="red">Ketik RESET untuk mengonfirmasi.</Alert></div>}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Aturan booking & approval">
          <form action={updateSettings} className="grid gap-3 sm:grid-cols-2">
            <Field label="Nama perusahaan (di SPK)" className="sm:col-span-2"><input name="companyName" defaultValue={st.companyName} className={input} /></Field>
            <Field label="Jumlah lapis approval" hint="Lapis 1 Leader Employee, lapis 2 Leader Admin, lapis 3 Manajemen.">
              <select name="approvalLevels" defaultValue={st.approvalLevels} className={input}><option value={1}>1 lapis</option><option value={2}>2 lapis</option><option value={3}>3 lapis</option></select>
            </Field>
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
            <div className="sm:col-span-2"><button className={btn.primary}>Simpan setelan</button></div>
          </form>
        </Card>
        <div className="space-y-4">
          <Card title="Approver per divisi">
            <form action={updateMatrix}>
              <Table head={["Divisi", ...levels.map((l) => `Lapis ${l}`)]}>
                {divs.map((d) => (
                  <tr key={d.id}>
                    <td className={`${td} text-xs font-medium`}>{d.code}</td>
                    {levels.map((l) => {
                      const cur = matrix.find((m) => m.divisionId === d.id && m.level === l)?.approverId;
                      return (
                        <td key={l} className={td}>
                          <select name={`m_${d.id}_${l}`} defaultValue={cur ?? ""} className={`${input} py-1! text-xs! ${l > st.approvalLevels ? "opacity-50" : ""}`}>
                            <option value="">-</option>
                            {users.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.roles.filter((r) => r !== "pemohon").map((r) => ROLE_LABEL[r]).join(", ")})</option>)}
                          </select>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </Table>
              <p className="mt-2 text-xs text-slate-500">Lapis di atas jumlah lapis aktif diabaikan. Jika pemohon adalah approver lapis tersebut, pengajuan langsung naik ke lapis berikutnya (tetap disetujui manusia).</p>
              <button className={`${btn.primary} mt-3`}>Simpan approver</button>
            </form>
          </Card>
          <Card title="Reset data demo" className="border-red-200">
            <form action={resetDemo} className="space-y-2">
              <p className="text-sm text-slate-600">Menghapus semua data dan membuat ulang data dummy (500 pengguna, 200 kendaraan, 30 driver, ±3.000 booking) relatif terhadap tanggal hari ini.</p>
              <input name="confirm" placeholder="Ketik RESET" className={input} />
              <button className={btn.danger}>Reset data demo</button>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}
