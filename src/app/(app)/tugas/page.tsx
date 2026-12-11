import Link from "next/link";
import { and, desc, eq, inArray } from "drizzle-orm";
import { QrCode, MapPin, Clock, Users, CarFront } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { PageHeader, Card, Badge, Alert, Empty } from "@/components/ui";
import { fmtDateTime, fmtTime, jktDate, TRAVEL_LABEL } from "@/lib/format";

export const metadata = { title: "Tugas saya" };

export default async function DriverTasks({ searchParams }: { searchParams: Promise<{ ok?: string; code?: string }> }) {
  const sp = await searchParams;
  const user = await requireRole("driver", "admin_ga");
  if (!user.driverId)
    return (
      <>
        <PageHeader title="Tugas saya" />
        <Alert tone="sky">Akun ini belum ditautkan ke data driver. Hubungi Admin GA.</Alert>
      </>
    );
  const db = await getDb();
  const sel = {
    b: s.bookings,
    requester: s.users.name,
    plate: s.vehicles.plate,
    model: s.vehicles.model,
    token: s.vehicles.qrToken,
  };
  const base = () =>
    db
      .select(sel)
      .from(s.bookings)
      .innerJoin(s.users, eq(s.users.id, s.bookings.requesterId))
      .innerJoin(s.vehicles, eq(s.vehicles.id, s.bookings.vehicleId));
  const [active, done] = await Promise.all([
    base().where(and(eq(s.bookings.driverId, user.driverId), inArray(s.bookings.status, ["assigned", "in_use"]))).orderBy(s.bookings.startAt),
    base().where(and(eq(s.bookings.driverId, user.driverId), eq(s.bookings.status, "returned"))).orderBy(desc(s.bookings.endAt)).limit(5),
  ]);
  // carpool: one card per shared trip (the earliest booking), listing everyone on board
  const groups = new Map<number, typeof active>();
  for (const x of active) if (x.b.tripLeadId) groups.set(x.b.tripLeadId, [...(groups.get(x.b.tripLeadId) || []), x]);
  const seen = new Set<number>();
  const merged = active.filter((x) => {
    if (!x.b.tripLeadId) return true;
    if (seen.has(x.b.tripLeadId)) return false;
    seen.add(x.b.tripLeadId);
    return true;
  });
  const riders = (x: (typeof active)[number]) => (x.b.tripLeadId ? groups.get(x.b.tripLeadId)! : [x]);
  const now = new Date();
  const today = jktDate(now);
  const onTrip = merged.filter((x) => x.b.status === "in_use");
  const upcoming = merged.filter((x) => x.b.status === "assigned");
  const todays = upcoming.filter((x) => jktDate(x.b.startAt) <= today);
  const later = upcoming.filter((x) => jktDate(x.b.startAt) > today);

  const TaskCard = ({ x, kind }: { x: (typeof active)[number]; kind: "out" | "in" | "later" }) => {
    const late = kind === "in" && x.b.endAt < now;
    return (
      <div className={`rounded-2xl border bg-white p-4 shadow-[0_1px_3px_rgba(16,24,40,0.06)] ${late ? "border-red-300" : "border-slate-200/80"}`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-lg font-black text-slate-900"><CarFront className="h-5 w-5 text-brand-700" aria-hidden /> {x.plate}</div>
            <div className="text-xs text-slate-500">{x.model}</div>
          </div>
          {late ? <Badge tone="red">Terlambat kembali</Badge> : kind === "in" ? <Badge tone="indigo">Sedang jalan</Badge> : <Badge tone="sky">Belum diambil</Badge>}
        </div>
        <dl className="mt-3 space-y-1.5 text-sm text-slate-700">
          <div className="flex items-center gap-2"><MapPin className="h-4 w-4 shrink-0 text-slate-400" aria-hidden /> {x.b.destination} · {TRAVEL_LABEL[x.b.travelType] || "Pulang Pergi"}</div>
          <div className="flex items-center gap-2"><Clock className="h-4 w-4 shrink-0 text-slate-400" aria-hidden /> {fmtDateTime(x.b.startAt)} – {jktDate(x.b.startAt) === jktDate(x.b.endAt) ? fmtTime(x.b.endAt) : fmtDateTime(x.b.endAt)}</div>
          <div className="flex items-start gap-2"><Users className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />
            {riders(x).length > 1 ? (
              <span><b>Perjalanan gabungan · {riders(x).reduce((a, r) => a + r.b.passengers, 0)} penumpang</b>{riders(x).map((r) => <span key={r.b.id} className="block text-xs text-slate-600">{r.requester} · {r.b.passengers} org · {fmtTime(r.b.startAt)}–{fmtTime(r.b.endAt)}</span>)}</span>
            ) : (
              <span>{x.requester} · {x.b.passengers} penumpang</span>
            )}
          </div>
        </dl>
        {kind !== "later" && (
          <Link href={`/scan/${x.token}`} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 py-3 text-base font-bold text-white hover:bg-brand-800">
            <QrCode className="h-5 w-5" aria-hidden /> {kind === "out" ? "Check-out: ambil kendaraan" : "Check-in: kembalikan kendaraan"}
          </Link>
        )}
        <Link href={`/booking/${x.b.id}`} className="mt-2 block text-center text-xs font-bold text-brand-700">Detail & SPK {x.b.code}</Link>
      </div>
    );
  };

  return (
    <>
      <PageHeader title="Tugas saya" subtitle="Scan QR di kendaraan dengan kamera HP, atau tekan tombol di kartu tugas." />
      {sp.ok && <div className="mb-4"><Alert tone="emerald">{sp.code}: {sp.ok === "checkout" ? "kendaraan tercatat keluar. Selamat jalan." : "kendaraan tercatat kembali. Terima kasih."}</Alert></div>}
      <div className="space-y-6">
        {onTrip.length > 0 && (
          <section>
            <h2 className="mb-2 text-sm font-black uppercase tracking-wider text-slate-500">Sedang jalan</h2>
            <div className="grid gap-3 md:grid-cols-2">{onTrip.map((x) => <TaskCard key={x.b.id} x={x} kind="in" />)}</div>
          </section>
        )}
        <section>
          <h2 className="mb-2 text-sm font-black uppercase tracking-wider text-slate-500">Hari ini</h2>
          {todays.length ? <div className="grid gap-3 md:grid-cols-2">{todays.map((x) => <TaskCard key={x.b.id} x={x} kind="out" />)}</div> : <Empty>Tidak ada tugas berangkat hari ini.</Empty>}
        </section>
        {later.length > 0 && (
          <section>
            <h2 className="mb-2 text-sm font-black uppercase tracking-wider text-slate-500">Mendatang</h2>
            <div className="grid gap-3 md:grid-cols-2">{later.map((x) => <TaskCard key={x.b.id} x={x} kind="later" />)}</div>
          </section>
        )}
        {done.length > 0 && (
          <Card title="Selesai terakhir">
            <ul className="divide-y divide-slate-100 text-sm">
              {done.map((x) => (
                <li key={x.b.id} className="flex justify-between py-2"><span>{x.plate} · {x.b.destination}</span><span className="text-slate-500">{fmtDateTime(x.b.endAt)}</span></li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}
