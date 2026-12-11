import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { requireUser, hasRole, canSeePrivate } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { approverFor, bookingDisplayStatus } from "@/lib/domain";
import { getSettings } from "@/lib/settings";
import { Card, PageHeader, StatusBadge, Badge, btn, input, Alert } from "@/components/ui";
import { fmtDateTime, rupiah, TRAVEL_LABEL, DRIVE_LABEL, FUEL_LABEL, maskPhone, num } from "@/lib/format";
import { decide, cancelBooking, rateBooking, requestCancel } from "../actions";
import { CostForm } from "./cost-form";

export default async function BookingDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; err?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireUser();
  const settings = await getSettings();
  const db = await getDb();
  const [row] = await db
    .select({ b: s.bookings, requester: s.users, division: s.divisions })
    .from(s.bookings)
    .innerJoin(s.users, eq(s.users.id, s.bookings.requesterId))
    .innerJoin(s.divisions, eq(s.divisions.id, s.bookings.divisionId))
    .where(eq(s.bookings.id, Number(id)));
  if (!row) notFound();
  const { b, requester, division } = row;
  const matrix = await db.select().from(s.approvalMatrix).where(eq(s.approvalMatrix.divisionId, b.divisionId));
  const isOwner = b.requesterId === user.id;
  const isGa = hasRole(user, "admin_ga");
  const isApproverAny = matrix.some((m) => m.approverId === user.id);
  const isMyDriver = !!user.driverId && b.driverId === user.driverId;
  const isOps = isGa || isMyDriver;
  if (!(isOwner || isGa || isApproverAny || isMyDriver)) notFound();

  const [vehicle] = b.vehicleId ? await db.select().from(s.vehicles).where(eq(s.vehicles.id, b.vehicleId)) : [];
  const [driver] = b.driverId ? await db.select().from(s.drivers).where(eq(s.drivers.id, b.driverId)) : [];
  // carpool: voucher & allowance live on the lead booking of the shared trip
  const leadId = b.tripLeadId ?? b.id;
  const mates = b.tripLeadId
    ? await db.select({ id: s.bookings.id, code: s.bookings.code, name: s.users.name, passengers: s.bookings.passengers, status: s.bookings.status }).from(s.bookings).innerJoin(s.users, eq(s.users.id, s.bookings.requesterId)).where(eq(s.bookings.tripLeadId, b.tripLeadId))
    : [];
  const [leadRow] = leadId !== b.id ? await db.select({ voucherId: s.bookings.voucherId, costAllowance: s.bookings.costAllowance }).from(s.bookings).where(eq(s.bookings.id, leadId)) : [{ voucherId: b.voucherId, costAllowance: b.costAllowance }];
  const [voucher] = leadRow?.voucherId ? await db.select().from(s.vouchers).where(eq(s.vouchers.id, leadRow.voucherId)) : [];
  const approvals = await db
    .select({ a: s.approvals, name: s.users.name })
    .from(s.approvals)
    .innerJoin(s.users, eq(s.users.id, s.approvals.approverId))
    .where(eq(s.approvals.bookingId, b.id))
    .orderBy(asc(s.approvals.decidedAt));
  const handovers = await db
    .select({ h: s.handovers, name: s.users.name })
    .from(s.handovers)
    .innerJoin(s.users, eq(s.users.id, s.handovers.confirmedById))
    .where(eq(s.handovers.bookingId, b.id))
    .orderBy(asc(s.handovers.at));
  const costs = await db.select().from(s.tripCosts).where(eq(s.tripCosts.bookingId, b.id)).orderBy(asc(s.tripCosts.submittedAt));
  const incidents = await db.select().from(s.incidents).where(eq(s.incidents.bookingId, b.id));
  const [assigner] = b.assignedById ? await db.select({ name: s.users.name }).from(s.users).where(eq(s.users.id, b.assignedById)) : [];
  const now = new Date();
  const status = bookingDisplayStatus(b, now);
  const currentApprover = b.status === "pending" ? await approverFor(b.divisionId, b.currentLevel) : null;
  const [currentApproverName] = currentApprover ? await db.select({ name: s.users.name }).from(s.users).where(eq(s.users.id, currentApprover)) : [];
  const canDecide = currentApprover === user.id;
  const canCancel = isGa && ["pending", "revise", "approved", "assigned"].includes(b.status);
  const canRequestCancel = isOwner && !isGa && ["pending", "revise", "approved", "assigned"].includes(b.status) && !b.cancelRequestedAt;
  const canHandover = ["assigned", "in_use"].includes(b.status) && !!vehicle && (isOps || (isOwner && b.driveMode === "self_drive"));
  const checkout = handovers.find((x) => x.h.type === "checkout");
  const checkin = handovers.find((x) => x.h.type === "checkin");
  const km = checkout && checkin ? checkin.h.odometer - checkout.h.odometer : 0;
  const activeCost = costs.find((c) => c.status !== "rejected");
  const waitingDays = b.status === "pending" ? (now.getTime() - b.updatedAt.getTime()) / 86400000 : 0;

  type Ev = { at: Date; title: string; body?: string; tone: string };
  const events: Ev[] = [{ at: b.createdAt, title: "Pengajuan dibuat", body: `oleh ${requester.name}`, tone: "slate" }];
  approvals.forEach(({ a, name }) =>
    events.push({
      at: a.decidedAt,
      title: `${a.decision === "approved" ? "Disetujui" : a.decision === "rejected" ? "Ditolak" : "Diminta revisi"} · ${a.level === 1 ? "TL" : "Admin GA"}`,
      body: `${name}${a.note ? ` — “${a.note}”` : ""}`,
      tone: a.decision === "approved" ? "emerald" : a.decision === "rejected" ? "red" : "orange",
    })
  );
  if (b.assignedAt) events.push({ at: b.assignedAt, title: "Kendaraan & driver ditugaskan", body: `oleh ${assigner?.name || "Admin GA"}${b.assignNote ? ` — ${b.assignNote}` : ""}`, tone: "indigo" });
  if (isOps) handovers.forEach(({ h, name }) =>
    events.push({
      at: h.at,
      title: h.type === "checkout" ? "Serah terima keluar (check-out)" : "Kendaraan kembali (check-in)",
      body: `Dikonfirmasi ${name} · odometer ${num(h.odometer)} km · BBM ${FUEL_LABEL(h.fuelLevel)} · ${h.condition}`,
      tone: h.type === "checkout" ? "indigo" : "emerald",
    })
  );
  if (isOps) costs.forEach((c) => events.push({ at: c.submittedAt, title: "Laporan biaya dikirim", body: rupiah(c.fuel + c.toll + c.parking + c.other), tone: "slate" }));
  if (b.cancelRequestedAt) events.push({ at: b.cancelRequestedAt, title: "Pemohon meminta pembatalan", body: b.cancelRequestNote, tone: "orange" });
  if (b.status === "rejected" && b.cancelReason.startsWith("Expired")) events.push({ at: b.updatedAt, title: "Rejected otomatis (expired)", body: "Jadwal berangkat terlewati sebelum disetujui", tone: "red" });
  if (b.status === "cancelled") events.push({ at: b.updatedAt, title: "Dibatalkan oleh Admin GA", body: b.cancelReason, tone: "red" });
  events.sort((x, y) => +x.at - +y.at);
  const dot: Record<string, string> = { slate: "bg-slate-400", emerald: "bg-emerald-500", red: "bg-red-500", orange: "bg-orange-500", indigo: "bg-indigo-500" };

  return (
    <>
      <PageHeader
        title={`${b.code}`}
        subtitle={<span className="flex flex-wrap items-center gap-2"><StatusBadge status={status} ops={isOps} />{b.status === "pending" && <span>menunggu {currentApproverName?.name}</span>}</span>}
        actions={
          <>
            {isGa && b.status === "approved" && <Link href={`/penugasan/${b.id}`} className={btn.primary}>Proses approval Admin GA</Link>}
            {canHandover && <Link href={`/scan/${vehicle!.qrToken}`} className={btn.primary}>{b.status === "assigned" ? "Check-out (ambil kendaraan)" : "Check-in (kembalikan)"}</Link>}
            {["assigned", "in_use", "returned"].includes(b.status) && <Link href={`/booking/${b.id}/spk`} className={btn.secondary}>SPK</Link>}
            {["in_use", "returned"].includes(b.status) && (isOwner || isOps) && <Link href={`/insiden/baru?booking=${b.id}`} className={btn.secondary}>Laporkan insiden</Link>}
          </>
        }
      />
      {sp.ok === "baru" && <div className="mb-4"><Alert tone="emerald">Pengajuan terkirim. Anda akan mendapat notifikasi setiap ada keputusan.</Alert></div>}
      {sp.ok === "minta-batal" && <div className="mb-4"><Alert tone="emerald">Permintaan pembatalan terkirim ke Admin GA.</Alert></div>}
      {isGa && b.cancelRequestedAt && canCancel && <div className="mb-4"><Alert tone="red">Pemohon meminta booking ini dibatalkan{b.cancelRequestNote ? `: “${b.cancelRequestNote}”` : ""}. Batalkan lewat kotak di kanan.</Alert></div>}
      {isOwner && b.cancelRequestedAt && !["cancelled", "rejected", "returned"].includes(b.status) && <div className="mb-4"><Alert tone="sky">Permintaan pembatalan sudah dikirim ke Admin GA.</Alert></div>}
      {["rejected", "cancelled"].includes(b.status) && !isOps && (
        <div className="mb-4"><Alert tone="red">{b.status === "cancelled" ? `Dibatalkan Admin GA: ${b.cancelReason}` : `Ditolak: ${approvals.filter((x) => x.a.decision === "rejected").pop()?.a.note || b.cancelReason || "-"}`}</Alert></div>
      )}
      {isOwner && b.status === "assigned" && b.driveMode === "self_drive" && <div className="mb-4"><Alert tone="sky">Anda menyetir sendiri. Saat mengambil dan mengembalikan kendaraan, scan QR di kendaraan (atau tekan tombol Check-out/Check-in di atas).</Alert></div>}
      {sp.ok === "rating" && <div className="mb-4"><Alert tone="emerald">Terima kasih atas penilaiannya.</Alert></div>}
      {sp.err === "catatan" && <div className="mb-4"><Alert tone="red">Alasan wajib diisi saat menolak.</Alert></div>}
      {status === "overdue" && isOps && <div className="mb-4"><Alert tone="red">Kendaraan terlambat kembali sejak {fmtDateTime(b.endAt)}.</Alert></div>}
      {b.status === "pending" && waitingDays >= settings.staleApprovalDays && (
        <div className="mb-4"><Alert>Pengajuan ini sudah menunggu {Math.floor(waitingDays)} hari di Leader. Tidak ada persetujuan otomatis; approver sudah diingatkan lewat notifikasi.</Alert></div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {canDecide && (
            <Card title="Keputusan Anda sebagai Leader" className="border-amber-300 ring-1 ring-amber-200">
              <form action={decide} className="space-y-3">
                <input type="hidden" name="id" value={b.id} />
                <textarea name="note" rows={2} placeholder="Alasan (wajib jika menolak)" className={input} />
                <div className="flex flex-wrap gap-2">
                  <button name="decision" value="approved" className={btn.primary}>Setujui</button>
                  <button name="decision" value="rejected" className={btn.danger}>Tolak</button>
                </div>
              </form>
            </Card>
          )}
          <Card title="Detail perjalanan">
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <Item k="Tujuan" v={b.destination} />
              <Item k="Keperluan" v={b.purpose} />
              <Item k="Berangkat" v={fmtDateTime(b.startAt)} />
              <Item k="Kembali (rencana)" v={fmtDateTime(b.endAt)} />
              <Item k="Jenis" v={`${TRAVEL_LABEL[b.travelType]} · ${b.passengers} orang`} />
              <Item k="Pengemudi" v={DRIVE_LABEL[b.driveMode]} />
              <Item k="Pemohon" v={`${requester.name} (${requester.position})`} />
              <Item k="Divisi / cost center" v={`${division.name} · ${division.costCenter}`} />
              {canSeePrivate(user) && <Item k="Kontak pemohon" v={requester.phone} />}
              {!canSeePrivate(user) && isGa === false && !isOwner && <Item k="Kontak pemohon" v={maskPhone(requester.phone)} />}
            </dl>
          </Card>
          <Card title="Riwayat status">
            <ol className="relative space-y-4 border-l border-slate-200 pl-5">
              {events.map((e, i) => (
                <li key={i}>
                  <span className={`absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full ${dot[e.tone]}`} />
                  <div className="text-sm font-medium text-slate-800">{e.title}</div>
                  <div className="text-xs text-slate-500">{fmtDateTime(e.at)}{e.body ? ` · ${e.body}` : ""}</div>
                </li>
              ))}
              {b.status === "approved" && (
                <li>
                  <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full border-2 border-sky-500 bg-white" />
                  <div className="text-sm font-medium text-sky-800">Waiting for Approval GA</div>
                  <div className="text-xs text-slate-500">Admin GA menyetujui sekaligus menugaskan kendaraan & driver</div>
                </li>
              )}
              {b.status === "pending" && (
                <li>
                  <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full border-2 border-amber-500 bg-white" />
                  <div className="text-sm font-medium text-amber-800">Waiting for Approval TL</div>
                  <div className="text-xs text-slate-500">{currentApproverName?.name}</div>
                </li>
              )}
            </ol>
          </Card>

          {b.status === "returned" && isOps && (
            <Card title="Laporan biaya perjalanan">
              {costs.map((c) => (
                <div key={c.id} className="mb-3 rounded-lg border border-slate-200 p-3 text-sm">
                  <div className="flex items-center justify-between">
                    <b>{rupiah(c.fuel + c.toll + c.parking + c.other)}</b>
                    <Badge tone={c.status === "approved" ? "emerald" : c.status === "rejected" ? "red" : "amber"}>{c.status === "approved" ? "Disetujui" : c.status === "rejected" ? "Ditolak" : "Menunggu review GA"}</Badge>
                  </div>
                  <div className="mt-1 text-xs text-slate-600">BBM {rupiah(c.fuel)} ({c.fuelLiters} L) · Tol {rupiah(c.toll)} · Parkir {rupiah(c.parking)} · Lain {rupiah(c.other)}</div>
                  {c.reviewNote && <div className="mt-1 text-xs text-red-700">Catatan GA: {c.reviewNote}</div>}
                </div>
              ))}
              {!activeCost && isGa && <CostForm bookingId={b.id} km={km} />}
              {!costs.length && !isGa && <p className="text-sm text-slate-500">Belum ada laporan biaya.</p>}
            </Card>
          )}

          {b.status === "returned" && isOwner && b.ratingGa == null && (
            <Card title="Penilaian perjalanan (opsional)">
              <form action={rateBooking} id="rating" className="space-y-3 text-sm">
                <input type="hidden" name="id" value={b.id} />
                {b.driverId && <Stars name="ratingDriver" label="Driver" />}
                <Stars name="ratingGa" label="Layanan GA (kendaraan & proses)" />
                <textarea name="ratingNote" rows={2} placeholder="Catatan (opsional)" className={input} />
                <button className={btn.primary}>Kirim penilaian</button>
              </form>
            </Card>
          )}
          {b.ratingGa != null && (
            <Card title="Penilaian">
              <p className="text-sm text-slate-700">{b.ratingDriver ? `Driver: ${"★".repeat(b.ratingDriver)}${"☆".repeat(5 - b.ratingDriver)} · ` : ""}GA: {"★".repeat(b.ratingGa)}{"☆".repeat(5 - b.ratingGa)}{b.ratingNote ? ` · “${b.ratingNote}”` : ""}</p>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card title="Kendaraan & driver">
            {vehicle && ["assigned", "in_use", "returned"].includes(b.status) ? (
              <div className="space-y-3 text-sm">
                <div>
                  <div className="text-lg font-semibold text-slate-900">{vehicle.plate}</div>
                  <div className="text-slate-600">{vehicle.brand} {vehicle.model} · {vehicle.color}</div>
                  <div className="text-xs text-slate-500">{vehicle.pool}</div>
                </div>
                {driver ? (
                  <div className="rounded-lg bg-slate-50 p-3">
                    <div className="font-medium text-slate-800">{driver.name}</div>
                    <a href={`tel:${driver.phone}`} className="text-brand-700 hover:underline">{driver.phone}</a>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500">Setir sendiri</div>
                )}
                {mates.length > 1 && (
                  <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-slate-700">
                    <div className="mb-1 font-bold text-sky-800">Perjalanan gabungan · {mates.reduce((a, m) => a + m.passengers, 0)} orang</div>
                    {mates.filter((m) => m.status !== "cancelled").map((m) => <div key={m.id}>{isGa ? <Link href={`/booking/${m.id}`} className="text-brand-700 hover:underline">{m.code}</Link> : m.code} · {m.name} · {m.passengers} orang</div>)}
                  </div>
                )}
                {voucher && (isOwner || isGa || isOps) && <div className="text-xs text-slate-600">Voucher BBM: <b>{voucher.code}</b> ({rupiah(voucher.amount)})</div>}
                {(isGa || isOps) && <div className="text-xs text-slate-600">Plafon tol/parkir/lain: <b>{rupiah(leadRow?.costAllowance ?? 0)}</b></div>}
                {km > 0 && isOps && <div className="text-xs text-slate-600">Jarak tempuh: <b>{num(km)} km</b></div>}
              </div>
            ) : (
              <p className="text-sm text-slate-500">{["pending", "approved", "revise"].includes(b.status) ? "Belum ditugaskan. Admin GA menentukan kendaraan dan driver saat approval." : "-"}</p>
            )}
          </Card>
          {checkout && isOps && (
            <Card title="Serah terima">
              <ul className="space-y-3 text-xs text-slate-600">
                {[checkout, checkin].filter(Boolean).map((x) => (
                  <li key={x!.h.id}>
                    <b className="text-slate-800">{x!.h.type === "checkout" ? "Keluar" : "Kembali"}</b> · {fmtDateTime(x!.h.at)}<br />
                    {num(x!.h.odometer)} km · BBM {FUEL_LABEL(x!.h.fuelLevel)} · {x!.h.condition}<br />Dikonfirmasi {x!.name}
                    {x!.h.photo && <img src={x!.h.photo} alt="Foto serah terima" className="mt-1 h-24 rounded border object-cover" />}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {incidents.length > 0 && (
            <Card title="Insiden">
              {incidents.map((i) => (
                <Link key={i.id} href={`/insiden/${i.id}`} className="block text-sm text-brand-700 hover:underline">{i.type} · {i.description}</Link>
              ))}
            </Card>
          )}
          {canCancel && (
            <Card title="Batalkan booking (Admin GA)">
              <form action={cancelBooking} className="space-y-2">
                <input type="hidden" name="id" value={b.id} />
                <input name="reason" required defaultValue={b.cancelRequestNote ? `Permintaan pemohon: ${b.cancelRequestNote}` : ""} placeholder="Alasan pembatalan" className={input} />
                <button className={btn.danger}>Batalkan booking</button>
              </form>
            </Card>
          )}
          {canRequestCancel && (
            <Card title="Tidak jadi berangkat?">
              <form action={requestCancel} className="space-y-2">
                <input type="hidden" name="id" value={b.id} />
                <input name="note" required placeholder="Alasan, mis. rapat dibatalkan" className={input} />
                <button className={btn.secondary}>Minta pembatalan ke Admin GA</button>
                <p className="text-xs text-slate-500">Pembatalan dilakukan oleh Admin GA.</p>
              </form>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function Item({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{k}</dt>
      <dd className="text-slate-800">{v}</dd>
    </div>
  );
}

function Stars({ name, label }: { name: string; label: string }) {
  return (
    <fieldset>
      <legend className="mb-1 font-medium text-slate-700">{label}</legend>
      <div className="flex gap-3">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="flex items-center gap-1">
            <input type="radio" name={name} value={n} defaultChecked={n === 5} required /> {n}★
          </label>
        ))}
      </div>
    </fieldset>
  );
}
