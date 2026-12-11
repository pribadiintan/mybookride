import Link from "next/link";
import { and, asc, desc, eq, gte, ilike, inArray, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { getSettings } from "@/lib/settings";
import { docFlags } from "@/lib/domain";
import { PageHeader, Table, td, Badge, btn, input, Card, Field, Alert, Pager } from "@/components/ui";
import { fmtDate, rupiah, num } from "@/lib/format";
import { updateMaintenance, promoteStarted } from "./actions";
import { MAINT_TYPE } from "./types";

export const metadata = { title: "Perawatan & dokumen" };
const ST: Record<string, { label: string; tone: "sky" | "amber" | "emerald" }> = {
  scheduled: { label: "Terjadwal", tone: "sky" },
  in_progress: { label: "Di bengkel", tone: "amber" },
  done: { label: "Selesai", tone: "emerald" },
};
type SP = { ok?: string; clash?: string; q?: string; jenis?: string; status?: string; sumber?: string; dari?: string; sampai?: string; page?: string };

export default async function Maintenance({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  await requireRole("admin_ga");
  await promoteStarted();
  const db = await getDb();
  const settings = await getSettings();
  const vehicles = await db.select().from(s.vehicles).where(eq(s.vehicles.active, true)).orderBy(s.vehicles.plate);
  const alerts = vehicles
    .map((v) => ({ v, f: docFlags(v, settings.docReminderDays).filter((x) => x.state !== "ok") }))
    .filter((x) => x.f.length)
    .sort((a, b) => b.f.filter((x) => x.state === "expired").length - a.f.filter((x) => x.state === "expired").length);

  const status = sp.status ?? "aktif";
  const isDate = (x?: string) => /^\d{4}-\d{2}-\d{2}$/.test(x || "");
  const cond = and(
    status === "aktif" ? inArray(s.maintenance.status, ["scheduled", "in_progress"]) : status && status !== "semua" ? eq(s.maintenance.status, status) : undefined,
    sp.q ? ilike(s.vehicles.plate, `%${sp.q}%`) : undefined,
    sp.jenis ? eq(s.maintenance.type, sp.jenis) : undefined,
    sp.sumber === "insiden" ? isNotNull(s.maintenance.incidentId) : sp.sumber === "rutin" ? isNull(s.maintenance.incidentId) : undefined,
    isDate(sp.dari) ? gte(s.maintenance.endDate, sp.dari!) : undefined,
    isDate(sp.sampai) ? lte(s.maintenance.startDate, sp.sampai!) : undefined
  );
  const per = 30;
  const page = Math.max(1, Number(sp.page) || 1);
  const [rows, [{ c, total }]] = await Promise.all([
    db
      .select({ m: s.maintenance, plate: s.vehicles.plate, model: s.vehicles.model })
      .from(s.maintenance)
      .innerJoin(s.vehicles, eq(s.vehicles.id, s.maintenance.vehicleId))
      .where(cond)
      .orderBy(status === "aktif" ? asc(s.maintenance.startDate) : desc(s.maintenance.startDate))
      .limit(per)
      .offset((page - 1) * per),
    db.select({ c: sql<number>`count(*)::int`, total: sql<number>`coalesce(sum(${s.maintenance.cost}),0)::bigint` }).from(s.maintenance).innerJoin(s.vehicles, eq(s.vehicles.id, s.maintenance.vehicleId)).where(cond),
  ]);
  const qs = new URLSearchParams(Object.entries({ q: sp.q, jenis: sp.jenis, status: sp.status, sumber: sp.sumber, dari: sp.dari, sampai: sp.sampai }).filter(([, v]) => v) as [string, string][]);
  const filtered = [...qs.keys()].length > 0;

  return (
    <>
      <PageHeader title="Perawatan & dokumen" actions={<Link href="/perawatan/baru" className={btn.primary}>+ Jadwalkan perawatan</Link>} />
      {sp.ok && <div className="mb-3"><Alert tone="emerald">Jadwal perawatan disimpan. Kendaraan terblokir dari booking pada tanggal tersebut.</Alert></div>}
      {sp.clash && <div className="mb-3"><Alert tone="red">Bentrok dengan booking yang sudah ditugaskan: {sp.clash}. Pindahkan ke kendaraan lain.</Alert></div>}

      <Card title="Jadwal Perawatan">
        <form className="mb-4 grid gap-2 sm:grid-cols-3 lg:grid-cols-[1.3fr_1fr_1fr_1fr_1fr_1fr_auto_auto] lg:items-end">
          <Field label="Cari plat"><input name="q" defaultValue={sp.q} placeholder="B 1234 ABC" className={input} /></Field>
          <Field label="Status">
            <select name="status" defaultValue={status} className={input}>
              <option value="aktif">Aktif</option>
              <option value="scheduled">Terjadwal</option>
              <option value="in_progress">Di bengkel</option>
              <option value="done">Selesai</option>
              <option value="semua">Semua</option>
            </select>
          </Field>
          <Field label="Jenis"><select name="jenis" defaultValue={sp.jenis || ""} className={input}><option value="">Semua</option>{Object.entries(MAINT_TYPE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Sumber"><select name="sumber" defaultValue={sp.sumber || ""} className={input}><option value="">Semua</option><option value="rutin">Rutin / terjadwal</option><option value="insiden">Dari laporan insiden</option></select></Field>
          <Field label="Dari"><input type="date" name="dari" defaultValue={sp.dari} className={input} /></Field>
          <Field label="Sampai"><input type="date" name="sampai" defaultValue={sp.sampai} className={input} /></Field>
          <button className={btn.primary}>Terapkan</button>
          {filtered ? <Link href="/perawatan" className={btn.secondary}>Reset</Link> : <span />}
        </form>
        <p className="mb-2 text-sm text-slate-500">{c} pekerjaan · total biaya {rupiah(Number(total))}</p>
        <Table head={["Kendaraan", "Jenis & bengkel", "Tanggal", "Biaya", "Status", "Biaya akhir"]} empty={!rows.length}>
          {rows.map(({ m, plate, model }) => (
            <tr key={m.id}>
              <td className={td}><b>{plate}</b><div className="text-xs text-slate-500">{model}</div></td>
              <td className={td}>
                {MAINT_TYPE[m.type] || m.type}
                <div className="text-xs text-slate-500">{m.vendor || "-"}</div>
                {m.incidentId && <div><Link href={`/insiden/${m.incidentId}`} className="text-xs font-bold text-brand-700 hover:underline">Dari laporan insiden</Link></div>}
              </td>
              <td className={`${td} whitespace-nowrap text-xs`}>{fmtDate(m.startDate)} – {fmtDate(m.endDate)}</td>
              <td className={`${td} whitespace-nowrap`}>{rupiah(m.cost)}</td>
              <td className={td}><Badge tone={ST[m.status]?.tone ?? "slate"}>{ST[m.status]?.label ?? m.status}</Badge></td>
              <td className={td}>
                {m.status !== "done" && (
                  <form action={updateMaintenance} className="flex w-40 flex-col gap-1">
                    <input type="hidden" name="id" value={m.id} />
                    <input name="cost" type="number" defaultValue={m.cost} className={`${input} py-1! text-xs!`} aria-label="Biaya akhir" title="Biaya akhir (Rp)" />
                    <div className="flex gap-1">
                      {m.status === "scheduled" && <button name="status" value="in_progress" className={`${btn.small} flex-1`}>Masuk</button>}
                      <button name="status" value="done" className={`${btn.small} flex-1`}>Selesai</button>
                    </div>
                  </form>
                )}
              </td>
            </tr>
          ))}
        </Table>
        <Pager page={page} pages={Math.ceil(c / per)} base={`/perawatan?${qs}`} />
        <p className="mt-3 text-xs text-slate-500">
          <b>Terjadwal</b> = belum masuk bengkel, otomatis berubah jadi <b>Di bengkel</b> pada tanggal mulai (atau tekan &quot;Masuk&quot;). Tekan <b>Selesai</b> saat kendaraan kembali dan isi biaya akhir. Perbaikan dari laporan insiden juga tercatat di sini, jadi biayanya hanya dihitung sekali di dashboard.
        </p>
      </Card>

      <Card title={`Perlu perhatian (${alerts.length} kendaraan)`} className="mt-4">
        <p className="mb-2 text-xs text-slate-500">Pengingat muncul {settings.docReminderDays} hari sebelum jatuh tempo.{settings.blockExpiredDocs ? " Kendaraan dengan pajak/KIR kedaluwarsa otomatis tidak bisa ditugaskan." : ""}</p>
        <div className="max-h-[420px] overflow-y-auto">
          <ul className="divide-y divide-slate-100">
            {alerts.map(({ v, f }) => (
              <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span><b>{v.plate}</b> <span className="text-xs text-slate-500">{v.brand} {v.model} · {num(v.odometer)} km</span></span>
                <span className="flex flex-wrap items-center gap-1">
                  {f.map((x) => <Badge key={x.key} tone={x.state === "expired" ? "red" : "amber"}>{x.label}{x.date ? ` · ${fmtDate(x.date)}` : ""}</Badge>)}
                  <Link href={`/perawatan/baru?v=${v.id}`} className={btn.small}>Jadwalkan</Link>
                  <Link href={`/master/kendaraan/${v.id}`} className={btn.small}>Perbarui data</Link>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </Card>
    </>
  );
}
