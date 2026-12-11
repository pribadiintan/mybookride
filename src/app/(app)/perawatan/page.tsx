import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { getSettings } from "@/lib/settings";
import { docFlags } from "@/lib/domain";
import { PageHeader, Table, td, Badge, btn, input, Card, Field, Alert } from "@/components/ui";
import { fmtDate, rupiah, jktDate, addDays, num } from "@/lib/format";
import { scheduleMaintenance, updateMaintenance } from "./actions";

export const metadata = { title: "Perawatan & dokumen" };
const TYPE: Record<string, string> = { servis: "Servis berkala", perbaikan: "Perbaikan", pajak: "Perpanjang pajak", kir: "Uji KIR", ban: "Ganti ban" };

export default async function Maintenance({ searchParams }: { searchParams: Promise<{ ok?: string; clash?: string; err?: string }> }) {
  const sp = await searchParams;
  await requireRole("admin_ga");
  const db = await getDb();
  const settings = await getSettings();
  const vehicles = await db.select().from(s.vehicles).where(eq(s.vehicles.active, true)).orderBy(s.vehicles.plate);
  const alerts = vehicles
    .map((v) => ({ v, f: docFlags(v, settings.docReminderDays).filter((x) => x.state !== "ok") }))
    .filter((x) => x.f.length)
    .sort((a, b) => b.f.filter((x) => x.state === "expired").length - a.f.filter((x) => x.state === "expired").length);
  const active = await db
    .select({ m: s.maintenance, plate: s.vehicles.plate, model: s.vehicles.model })
    .from(s.maintenance)
    .innerJoin(s.vehicles, eq(s.vehicles.id, s.maintenance.vehicleId))
    .where(inArray(s.maintenance.status, ["scheduled", "in_progress"]))
    .orderBy(s.maintenance.startDate);
  const done = await db
    .select({ m: s.maintenance, plate: s.vehicles.plate })
    .from(s.maintenance)
    .innerJoin(s.vehicles, eq(s.vehicles.id, s.maintenance.vehicleId))
    .where(eq(s.maintenance.status, "done"))
    .orderBy(desc(s.maintenance.startDate))
    .limit(15);
  const today = jktDate();
  return (
    <>
      <PageHeader title="Perawatan & dokumen" subtitle={`Pengingat muncul ${settings.docReminderDays} hari sebelum jatuh tempo. ${settings.blockExpiredDocs ? "Kendaraan dengan pajak/KIR kedaluwarsa otomatis tidak bisa ditugaskan." : ""}`} />
      {sp.ok && <div className="mb-3"><Alert tone="emerald">Jadwal perawatan disimpan. Kendaraan terblokir dari booking pada tanggal tersebut.</Alert></div>}
      {sp.clash && <div className="mb-3"><Alert tone="red">Bentrok dengan booking yang sudah ditugaskan: {sp.clash}. Pindahkan ke kendaraan lain.</Alert></div>}
      {sp.err && <div className="mb-3"><Alert tone="red">Periksa kembali isian jadwal.</Alert></div>}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card title={`Perlu perhatian (${alerts.length} kendaraan)`}>
            <div className="max-h-[420px] overflow-y-auto">
              <ul className="divide-y divide-slate-100">
                {alerts.map(({ v, f }) => (
                  <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                    <span><b>{v.plate}</b> <span className="text-xs text-slate-500">{v.brand} {v.model} · {num(v.odometer)} km</span></span>
                    <span className="flex flex-wrap items-center gap-1">
                      {f.map((x) => <Badge key={x.key} tone={x.state === "expired" ? "red" : "amber"}>{x.label}{x.date ? ` · ${fmtDate(x.date)}` : ""}</Badge>)}
                      <Link href={`/master/kendaraan/${v.id}`} className={btn.small}>Perbarui</Link>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </Card>
          <Card title="Jadwal perawatan berjalan & mendatang">
            <Table head={["Kendaraan", "Jenis", "Tanggal", "Bengkel", "Biaya", "Status", ""]} empty={!active.length}>
              {active.map(({ m, plate, model }) => (
                <tr key={m.id}>
                  <td className={td}><b>{plate}</b><div className="text-xs text-slate-500">{model}</div></td>
                  <td className={td}>{TYPE[m.type] || m.type}</td>
                  <td className={`${td} text-xs`}>{fmtDate(m.startDate)} – {fmtDate(m.endDate)}</td>
                  <td className={`${td} text-xs`}>{m.vendor}</td>
                  <td className={td}>{rupiah(m.cost)}</td>
                  <td className={td}><Badge tone={m.status === "in_progress" ? "amber" : "sky"}>{m.status === "in_progress" ? "Di bengkel" : "Terjadwal"}</Badge></td>
                  <td className={td}>
                    <form action={updateMaintenance} className="flex gap-1">
                      <input type="hidden" name="id" value={m.id} />
                      {m.status === "scheduled" && <button name="status" value="in_progress" className={btn.small}>Mulai</button>}
                      <input name="cost" type="number" defaultValue={m.cost} className={`${input} w-28! py-1! text-xs!`} aria-label="Biaya akhir" />
                      <button name="status" value="done" className={btn.small}>Selesai</button>
                    </form>
                  </td>
                </tr>
              ))}
            </Table>
          </Card>
          <Card title="Riwayat terakhir">
            <ul className="divide-y divide-slate-100 text-sm">
              {done.map(({ m, plate }) => (
                <li key={m.id} className="flex justify-between py-1.5"><span>{plate} · {TYPE[m.type] || m.type} · {m.vendor}</span><span className="text-slate-500">{fmtDate(m.startDate)} · {rupiah(m.cost)}</span></li>
              ))}
            </ul>
          </Card>
        </div>
        <Card title="Jadwalkan perawatan">
          <form action={scheduleMaintenance} className="space-y-3">
            <Field label="Kendaraan">
              <select name="vehicleId" required className={input}>
                <option value="">Pilih</option>
                {vehicles.map((v) => <option key={v.id} value={v.id}>{v.plate} · {v.model}</option>)}
              </select>
            </Field>
            <Field label="Jenis">
              <select name="type" className={input}>{Object.entries(TYPE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Mulai"><input type="date" name="startDate" required defaultValue={addDays(today, 1)} className={input} /></Field>
              <Field label="Selesai"><input type="date" name="endDate" required defaultValue={addDays(today, 1)} className={input} /></Field>
            </div>
            <Field label="Perkiraan biaya (Rp)"><input type="number" name="cost" min={0} className={input} /></Field>
            <Field label="Bengkel / vendor"><input name="vendor" className={input} /></Field>
            <Field label="Catatan"><input name="note" className={input} /></Field>
            <button className={`${btn.primary} w-full`}>Simpan & blokir booking</button>
            <p className="text-xs text-slate-500">Saat ditandai selesai, tanggal servis/pajak/KIR berikutnya diperbarui otomatis.</p>
          </form>
        </Card>
      </div>
    </>
  );
}
