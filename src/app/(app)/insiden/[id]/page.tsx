import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireUser, hasRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { PageHeader, Card, Badge, Field, input, btn, Alert } from "@/components/ui";
import { fmtDateTime, fmtDate, rupiah, jktDate } from "@/lib/format";
import { resolveIncident, sendToWorkshop } from "../actions";

export default async function IncidentDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireUser();
  const db = await getDb();
  const [row] = await db
    .select({ i: s.incidents, v: s.vehicles, reporter: s.users.name })
    .from(s.incidents)
    .innerJoin(s.vehicles, eq(s.vehicles.id, s.incidents.vehicleId))
    .innerJoin(s.users, eq(s.users.id, s.incidents.reportedById))
    .where(eq(s.incidents.id, Number(id)));
  if (!row || !(row.i.reportedById === user.id || hasRole(user, "admin_ga"))) notFound();
  const { i, v } = row;
  const [work] = await db.select().from(s.maintenance).where(eq(s.maintenance.incidentId, i.id));
  const isGa = hasRole(user, "admin_ga");
  const WS: Record<string, string> = { scheduled: "Terjadwal", in_progress: "Di bengkel", done: "Selesai" };
  return (
    <>
      <PageHeader title={`Insiden · ${v.plate}`} subtitle={<span className="flex gap-2"><Badge tone={i.status === "open" ? "amber" : "emerald"}>{i.status === "open" ? "Terbuka" : "Selesai"}</Badge><span className="capitalize">{i.type} · {i.severity}</span></span>} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Kejadian">
          <p className="text-sm text-slate-800">{i.description}</p>
          <p className="mt-2 text-xs text-slate-500">{fmtDateTime(i.occurredAt)} · dilaporkan {row.reporter}{i.bookingId && <> · <Link className="text-brand-700 hover:underline" href={`/booking/${i.bookingId}`}>lihat booking</Link></>}</p>
          {i.photo && <img src={i.photo} alt="Foto insiden" className="mt-3 max-h-64 rounded border" />}
        </Card>
        <Card title="Penanganan">
          {sp.ok && <div className="mb-3"><Alert tone="emerald">Perbaikan dijadwalkan. Biaya dicatat di Perawatan & Dokumen saat ditandai selesai.</Alert></div>}
          {sp.err && <div className="mb-3"><Alert tone="red">Periksa tanggal perbaikan.</Alert></div>}
          {work ? (
            <div className="space-y-2 text-sm text-slate-700">
              <div className="flex items-center gap-2"><Badge tone={work.status === "done" ? "emerald" : work.status === "in_progress" ? "amber" : "sky"}>{WS[work.status]}</Badge> {work.vendor || "Bengkel"}</div>
              <div>{fmtDate(work.startDate)} – {fmtDate(work.endDate)} · biaya {rupiah(work.cost)}{work.status !== "done" && " (perkiraan)"}</div>
              {isGa && work.status !== "done" && <Link href={`/perawatan?q=${encodeURIComponent(v.plate)}`} className={btn.small}>Kelola di Perawatan & Dokumen</Link>}
              {work.status !== "done" && <p className="text-xs text-slate-500">Insiden otomatis selesai saat perbaikan ditandai selesai.</p>}
            </div>
          ) : i.status === "resolved" ? (
            <p className="text-sm text-slate-700">{i.resolvedNote || "Selesai"}{i.repairCost ? ` · biaya ${rupiah(i.repairCost)}` : " · tanpa biaya perbaikan"}</p>
          ) : isGa ? (
            <div className="space-y-5">
              <form action={sendToWorkshop} className="space-y-3">
                <input type="hidden" name="id" value={i.id} />
                <div className="text-sm font-bold text-slate-800">Kirim ke bengkel</div>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Mulai"><input type="date" name="startDate" required defaultValue={jktDate()} className={input} /></Field>
                  <Field label="Selesai (perkiraan)"><input type="date" name="endDate" defaultValue={jktDate()} className={input} /></Field>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Bengkel"><input name="vendor" className={input} /></Field>
                  <Field label="Perkiraan biaya (Rp)"><input name="cost" type="number" min={0} className={input} /></Field>
                </div>
                <button className={btn.primary}>Jadwalkan perbaikan</button>
                <p className="text-xs text-slate-500">Kendaraan terblokir dari booking selama perbaikan. Biaya akhir diisi saat ditandai selesai di Perawatan & Dokumen.</p>
              </form>
              <form action={resolveIncident} className="space-y-2 border-t border-slate-100 pt-4">
                <input type="hidden" name="id" value={i.id} />
                <div className="text-sm font-bold text-slate-800">Atau tutup tanpa perbaikan</div>
                <Field label="Catatan"><input name="resolvedNote" placeholder="Misal: hanya lecet ringan, tidak perlu perbaikan" className={input} /></Field>
                <button className={btn.secondary}>Tandai selesai</button>
              </form>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Sedang ditangani Admin GA.</p>
          )}
        </Card>
      </div>
    </>
  );
}
