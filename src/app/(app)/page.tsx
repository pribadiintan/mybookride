import Link from "next/link";
import { and, eq, inArray, desc, sql } from "drizzle-orm";
import { requireUser, hasRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { fleetSnapshot, docFlags, unratedBooking, bookingDisplayStatus } from "@/lib/domain";
import { getSettings } from "@/lib/settings";
import { Card, PageHeader, Stat, StatusBadge, btn, Alert, Badge } from "@/components/ui";
import { fmtDateTime, fmtTime } from "@/lib/format";

export const metadata = { title: "Beranda" };

export default async function Home({ searchParams }: { searchParams: Promise<{ akses?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const db = await getDb();
  const settings = await getSettings();
  const now = new Date();
  const snap = await fleetSnapshot(now);
  const count = (code: string) => snap.vStates.filter((x) => x.st.code === code).length;
  const overdue = snap.vStates.filter((x) => x.st.code === "in_use" && x.st.overdue);
  const inUse = snap.vStates.filter((x) => x.st.code === "in_use");
  const freeDrivers = snap.dStates.filter((x) => x.st.code === "available").length;
  const mine = await db
    .select()
    .from(s.bookings)
    .where(and(eq(s.bookings.requesterId, user.id), inArray(s.bookings.status, ["pending", "revise", "approved", "assigned", "in_use"])))
    .orderBy(s.bookings.startAt)
    .limit(8);
  const unrated = settings.requireRating ? await unratedBooking(user.id) : null;
  const isGa = hasRole(user, "admin_ga");
  const docIssues = isGa
    ? snap.vehicles
        .filter((v) => v.active)
        .map((v) => ({ v, f: docFlags(v, settings.docReminderDays).filter((f) => f.state !== "ok") }))
        .filter((x) => x.f.length)
    : [];
  const [{ toAssign }] = isGa
    ? await db.select({ toAssign: sql<number>`count(*)::int` }).from(s.bookings).where(eq(s.bookings.status, "approved"))
    : [{ toAssign: 0 }];
  const todayCheckouts = isGa
    ? snap.bookings.filter((b) => b.status === "assigned" && b.startAt.getTime() - now.getTime() < 12 * 3600_000).length
    : 0;
  const recent = await db
    .select({ id: s.notifications.id, title: s.notifications.title, body: s.notifications.body, link: s.notifications.link, createdAt: s.notifications.createdAt })
    .from(s.notifications)
    .where(eq(s.notifications.userId, user.id))
    .orderBy(desc(s.notifications.createdAt))
    .limit(5);

  return (
    <>
      <PageHeader
        title={`Halo, ${user.name.split(" ")[0]}`}
        subtitle="Ringkasan kendaraan dan driver saat ini."
        actions={
          <Link href="/booking/baru" className={btn.primary}>
            + Buat booking
          </Link>
        }
      />
      {sp.akses === "ditolak" && (
        <div className="mb-4">
          <Alert tone="red">Anda tidak punya akses ke halaman tersebut.</Alert>
        </div>
      )}
      {unrated && (
        <div className="mb-4">
          <Alert>
            Anda belum memberi penilaian untuk perjalanan <b>{unrated.code}</b>. Penilaian wajib diisi sebelum membuat booking baru.{" "}
            <Link className="font-medium underline" href={`/booking/${unrated.id}#rating`}>
              Beri penilaian
            </Link>
          </Alert>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Kendaraan tersedia" value={count("available")} tone="emerald" href="/ketersediaan?status=available" />
        <Stat label="Sedang dipakai" value={inUse.length - overdue.length} tone="indigo" href="/ketersediaan?status=in_use" />
        <Stat label="Terlambat kembali" value={overdue.length} tone="red" href="/ketersediaan?status=overdue" />
        <Stat label="Dipesan (belum diambil)" value={count("booked")} tone="sky" href="/ketersediaan?status=booked" />
        <Stat label="Perawatan" value={count("maintenance")} tone="amber" href="/ketersediaan?status=maintenance" />
        <Stat label="Driver tersedia" value={`${freeDrivers}/${snap.drivers.filter((d) => d.active).length}`} tone="violet" href="/ketersediaan?tab=driver" />
      </div>

      {isGa && (
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          <Stat label="Menunggu penugasan" value={toAssign} tone="sky" href="/penugasan" hint="Booking yang sudah disetujui" />
          <Stat label="Serah terima ±12 jam ke depan" value={todayCheckouts} tone="indigo" href="/serah-terima" />
          <Stat label="Dokumen/servis perlu perhatian" value={docIssues.length} tone="amber" href="/perawatan" hint="Pajak, KIR, servis" />
        </div>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card title="Booking aktif saya" action={<Link className={btn.ghost} href="/booking">Semua</Link>}>
          {mine.length === 0 ? (
            <p className="text-sm text-slate-500">Tidak ada booking aktif.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {mine.map((b) => (
                <li key={b.id} className="py-2.5">
                  <Link href={`/booking/${b.id}`} className="flex items-start justify-between gap-3">
                    <span>
                      <span className="block text-sm font-medium text-slate-800">{b.destination}</span>
                      <span className="block text-xs text-slate-500">
                        {b.code} · {fmtDateTime(b.startAt)} – {fmtTime(b.endAt)}
                      </span>
                    </span>
                    <StatusBadge status={bookingDisplayStatus(b, now)} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Terlambat kembali" action={<Link className={btn.ghost} href="/ketersediaan?status=overdue">Lihat</Link>}>
          {overdue.length === 0 ? (
            <p className="text-sm text-slate-500">Tidak ada kendaraan yang terlambat.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {overdue.slice(0, 6).map(({ v, st }) =>
                st.code === "in_use" ? (
                  <li key={v.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                    <span>
                      <span className="block font-medium text-slate-800">
                        {v.plate} · {v.brand} {v.model.split(" ")[0]}
                      </span>
                      <span className="block text-xs text-slate-500">
                        {st.booking.requesterName} · seharusnya kembali {fmtDateTime(st.booking.endAt)}
                      </span>
                    </span>
                    <Badge tone="red">{Math.round((now.getTime() - st.booking.endAt.getTime()) / 3600000)} jam</Badge>
                  </li>
                ) : null
              )}
            </ul>
          )}
        </Card>

        <Card title="Notifikasi terbaru" action={<Link className={btn.ghost} href="/notifikasi">Semua</Link>}>
          {recent.length === 0 ? (
            <p className="text-sm text-slate-500">Belum ada notifikasi.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recent.map((n) => (
                <li key={n.id} className="py-2">
                  <Link href={n.link} className="block text-sm">
                    <span className="font-medium text-slate-800">{n.title}</span>
                    <span className="block text-xs text-slate-500">
                      {n.body} · {fmtDateTime(n.createdAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {isGa && (
          <Card title="Dokumen & servis yang perlu perhatian" action={<Link className={btn.ghost} href="/perawatan">Kelola</Link>}>
            <ul className="divide-y divide-slate-100">
              {docIssues.slice(0, 6).map(({ v, f }) => (
                <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span className="font-medium text-slate-800">{v.plate}</span>
                  <span className="flex flex-wrap gap-1">
                    {f.map((x) => (
                      <Badge key={x.key} tone={x.state === "expired" ? "red" : "amber"}>
                        {x.label} {x.state === "expired" ? "lewat" : "segera"}
                      </Badge>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </>
  );
}
