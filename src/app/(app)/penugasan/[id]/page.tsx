import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { getSettings } from "@/lib/settings";
import { availabilityForSlot, docFlags } from "@/lib/domain";
import { availableVouchers, recentLoad, carpoolCandidates } from "@/lib/assign";
import { Card, PageHeader, Badge, btn, input, Alert } from "@/components/ui";
import { fmtDateTime, rupiah, TRAVEL_LABEL, DRIVE_LABEL, SHIFT_LABEL, jktDate, fmtDate, num } from "@/lib/format";
import { assignBooking, gaDecline } from "../actions";

export default async function AssignPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ err?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  await requireRole("admin_ga");
  const db = await getDb();
  const settings = await getSettings();
  const [row] = await db
    .select({ b: s.bookings, name: s.users.name, div: s.divisions.name })
    .from(s.bookings)
    .innerJoin(s.users, eq(s.users.id, s.bookings.requesterId))
    .innerJoin(s.divisions, eq(s.divisions.id, s.bookings.divisionId))
    .where(eq(s.bookings.id, Number(id)));
  if (!row) notFound();
  const { b } = row;
  const me = await requireRole("admin_ga");
  const ownBooking = b.requesterId === me.id;
  if (b.status !== "approved")
    return (
      <>
        <PageHeader title={`Approval Admin GA · ${b.code}`} />
        <Alert tone="sky">Booking ini tidak sedang menunggu approval Admin GA. <Link className="underline" href={`/booking/${b.id}`}>Lihat detail</Link></Alert>
      </>
    );
  const a = await availabilityForSlot(b.startAt, b.endAt, settings);
  const fit = a.freeVehicles.filter((v) => v.seats >= b.passengers && (b.passengers <= 2 || v.type !== "Pikap"));
  const today = jktDate();
  const drivers = a.freeDrivers.filter((d) => !d.licenseExpiry || d.licenseExpiry >= today);
  const { vh, dh } = await recentLoad(fit.map((v) => v.id), drivers.map((d) => d.id));
  const ratings = await db.select({ driverId: s.bookings.driverId, r: s.bookings.ratingDriver }).from(s.bookings).where(eq(s.bookings.status, "returned"));
  const avgRating = new Map<number, number>();
  {
    const acc = new Map<number, [number, number]>();
    ratings.forEach((x) => {
      if (x.driverId && x.r) {
        const v = acc.get(x.driverId) || [0, 0];
        acc.set(x.driverId, [v[0] + x.r, v[1] + 1]);
      }
    });
    acc.forEach(([sum, n], k) => avgRating.set(k, sum / n));
  }
  const maxVh = Math.max(1, ...fit.map((v) => vh.get(v.id) || 0));
  const scoredV = fit
    .map((v) => {
      const reasons: string[] = [];
      let score = 100;
      const extra = v.seats - b.passengers;
      score -= extra * 4;
      if (extra <= 2) reasons.push("Kapasitas pas");
      const load = (vh.get(v.id) || 0) / maxVh;
      score -= load * 25;
      if (load < 0.3) reasons.push("Jarang dipakai 30 hari terakhir");
      score += (v.refKmPerLiter - 10) * 3;
      if (v.refKmPerLiter >= 12) reasons.push("Irit BBM");
      const soon = docFlags(v, settings.docReminderDays).some((f) => f.state !== "ok");
      if (soon) { score -= 10; reasons.push("Dokumen/servis segera jatuh tempo"); }
      return { v, score, reasons };
    })
    .sort((x, y) => y.score - x.score);
  const maxDh = Math.max(1, ...drivers.map((d) => dh.get(d.id) || 0));
  const scoredD = drivers
    .map((d) => {
      const reasons: string[] = [];
      let score = 100;
      if (d.inShift) reasons.push("Sesuai shift"); else { score -= 30; reasons.push("Di luar shift (lembur)"); }
      const load = (dh.get(d.id) || 0) / maxDh;
      score -= load * 30;
      if (load < 0.4) reasons.push("Beban kerja ringan");
      const r = avgRating.get(d.id);
      if (r) { score += (r - 4) * 10; if (r >= 4.3) reasons.push(`Rating ${r.toFixed(1)}`); }
      return { d, score, reasons, hours: dh.get(d.id) || 0 };
    })
    .sort((x, y) => y.score - x.score);
  const vouchers = await availableVouchers(jktDate(b.startAt));
  const carpool = await carpoolCandidates(b);

  return (
    <>
      <PageHeader title={`Approval Admin GA · ${b.code}`} subtitle={<Link href={`/booking/${b.id}`} className="text-brand-700 hover:underline">Lihat detail booking & riwayat approval</Link>} />
      {sp.err && <div className="mb-4"><Alert tone="red">{sp.err}</Alert></div>}
      {ownBooking && <div className="mb-4"><Alert tone="amber">Ini booking Anda sendiri. Approval Admin GA harus dilakukan oleh Admin GA lain.</Alert></div>}
      <Card className="mb-4">
        <div className="grid gap-3 text-sm sm:grid-cols-4">
          <div><div className="text-xs text-slate-500">Pemohon</div>{row.name}<div className="text-xs text-slate-500">{row.div}</div></div>
          <div><div className="text-xs text-slate-500">Tujuan</div>{b.destination}<div className="text-xs text-slate-500">{b.purpose}</div></div>
          <div><div className="text-xs text-slate-500">Waktu</div>{fmtDateTime(b.startAt)}<br />s/d {fmtDateTime(b.endAt)}</div>
          <div><div className="text-xs text-slate-500">Kebutuhan</div>{b.passengers} orang · {DRIVE_LABEL[b.driveMode]}<br />{TRAVEL_LABEL[b.travelType]}</div>
        </div>
      </Card>

      {carpool.length > 0 && (
        <Card title="Saran gabung perjalanan (rekomendasi, keputusan tetap di Anda)" className="mb-4 border-violet-200">
          <ul className="space-y-2">
            {carpool.map((c) => {
              const spare = c.seats ? c.seats - c.passengers : null;
              const canJoin = c.status === "assigned" && c.vehicleId && spare != null && spare >= b.passengers && (b.driveMode === "with_driver" ? !!c.driverId : true);
              return (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-sm">
                  <span>
                    <b>{c.code}</b> · {c.requester} · {c.destination} · {fmtDateTime(c.startAt)} · {c.passengers} orang
                    <span className="block text-xs text-slate-500">
                      {c.status === "assigned" ? `Sudah ditugaskan ke ${c.plate} · sisa ${spare} kursi` : "Juga menunggu penugasan: bisa ditugaskan ke kendaraan yang sama"}
                    </span>
                  </span>
                  {canJoin && (
                    <form action={assignBooking}>
                      <input type="hidden" name="id" value={b.id} />
                      <input type="hidden" name="vehicleId" value={c.vehicleId!} />
                      {c.driverId && <input type="hidden" name="driverId" value={c.driverId} />}
                      <input type="hidden" name="carpoolWith" value={c.id} />
                      <button className={btn.small}>Gabungkan ke {c.plate}</button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <form action={assignBooking} className="grid gap-4 lg:grid-cols-2">
        <input type="hidden" name="id" value={b.id} />
        <Card title={`Kendaraan tersedia (${scoredV.length})`}>
          {scoredV.length === 0 ? (
            <Alert tone="red">Tidak ada kendaraan yang cocok di jam ini. Hubungi pemohon untuk menggeser jadwal.</Alert>
          ) : (
            <div className="max-h-[520px] space-y-1.5 overflow-y-auto pr-1">
              {scoredV.map(({ v, reasons }, i) => (
                <label key={v.id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-2.5 text-sm has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
                  <input type="radio" name="vehicleId" value={v.id} defaultChecked={i === 0} className="mt-1" required />
                  <span className="flex-1">
                    <span className="flex items-center gap-2 font-medium text-slate-800">{v.plate} {i < 3 && <Badge tone="emerald">Rekomendasi</Badge>}</span>
                    <span className="block text-xs text-slate-500">{v.brand} {v.model} · {v.seats} kursi · {v.pool}</span>
                    <span className="mt-1 flex flex-wrap gap-1">{reasons.map((r) => <Badge key={r} tone={r.startsWith("Dokumen") ? "amber" : "slate"}>{r}</Badge>)}</span>
                  </span>
                  <span className="text-right text-xs text-slate-500">{num(vh.get(v.id) || 0)} jam<br />30 hari</span>
                </label>
              ))}
            </div>
          )}
        </Card>
        <div className="space-y-4">
          {b.driveMode === "with_driver" ? (
            <Card title={`Driver tersedia (${scoredD.length})`}>
              {scoredD.length === 0 ? (
                <Alert tone="red">Tidak ada driver bebas di jam ini.</Alert>
              ) : (
                <div className="max-h-[340px] space-y-1.5 overflow-y-auto pr-1">
                  {scoredD.map(({ d, reasons, hours }, i) => (
                    <label key={d.id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-2.5 text-sm has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
                      <input type="radio" name="driverId" value={d.id} defaultChecked={i === 0} className="mt-1" required />
                      <span className="flex-1">
                        <span className="flex items-center gap-2 font-medium text-slate-800">{d.name} {i < 2 && <Badge tone="emerald">Rekomendasi</Badge>}</span>
                        <span className="block text-xs text-slate-500">{d.phone} · {SHIFT_LABEL[d.shift]}</span>
                        <span className="mt-1 flex flex-wrap gap-1">{reasons.map((r) => <Badge key={r} tone={r.includes("luar") ? "amber" : "slate"}>{r}</Badge>)}</span>
                      </span>
                      <span className="text-right text-xs text-slate-500">{num(hours)} jam<br />30 hari</span>
                    </label>
                  ))}
                </div>
              )}
            </Card>
          ) : (
            <Card title="Driver"><p className="text-sm text-slate-600">Pemohon menyetir sendiri.</p></Card>
          )}
          <Card title="Voucher BBM">
            <select name="voucherId" className={input} defaultValue={vouchers[0]?.id ?? ""}>
              <option value="">Tanpa voucher</option>
              {vouchers.map((v) => (
                <option key={v.id} value={v.id}>{v.code} · {rupiah(v.amount)} · s/d {fmtDate(v.validTo)}</option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-500">{vouchers.length} voucher tersedia untuk tanggal berangkat.</p>
          </Card>
          <Card title="Catatan untuk pemohon & driver">
            <textarea name="note" rows={2} className={input} placeholder="Opsional, mis. titik jemput" />
            <button className={`${btn.primary} mt-3 w-full`} disabled={scoredV.length === 0 || ownBooking}>Setujui, tugaskan & terbitkan SPK</button>
          </Card>
          <Card title="Tidak disetujui?">
            <div className="space-y-2">
              <input form="decline" name="note" placeholder="Alasan penolakan (wajib)" className={input} />
              <div className="flex gap-2">
                <button form="decline" name="decision" value="rejected" className={btn.danger}>Tolak</button>
              </div>
            </div>
          </Card>
        </div>
      </form>
      <form id="decline" action={gaDecline}>
        <input type="hidden" name="id" value={b.id} />
      </form>
    </>
  );
}
