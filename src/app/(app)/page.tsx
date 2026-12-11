import { expireBackdated } from "@/lib/domain";
import Link from "next/link";
import { redirect } from "next/navigation";
import { and, eq, inArray, desc, sql } from "drizzle-orm";
import { requireUser, hasRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { fleetSnapshot, docFlags, unratedBooking, bookingDisplayStatus } from "@/lib/domain";
import { getSettings } from "@/lib/settings";
import { Card, PageHeader, Stat, StatusBadge, btn, Alert, Badge } from "@/components/ui";
import { fmtDateTime, fmtTime, jktDate } from "@/lib/format";
import { GaDashboard } from "@/components/ga-dashboard";
import { ShieldCheck, QrCode, AlarmClock, CheckSquare, Send, CarFront, Clock, CalendarPlus, ClipboardList, Star, ArrowRight } from "lucide-react";

export const metadata = { title: "Beranda" };

export default async function Home({ searchParams }: { searchParams: Promise<{ akses?: string; dari?: string; sampai?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  if (user.roles.includes("driver") && !user.roles.some((r) => ["pemohon", "leader", "admin_ga"].includes(r))) redirect("/tugas");
  const db = await getDb();
  await expireBackdated();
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

  const isLeader = hasRole(user, "leader");
  const [{ toApprove }] = isLeader
    ? await db
        .select({ toApprove: sql<number>`count(*)::int` })
        .from(s.bookings)
        .innerJoin(s.approvalMatrix, and(eq(s.approvalMatrix.divisionId, s.bookings.divisionId), eq(s.approvalMatrix.level, s.bookings.currentLevel)))
        .where(and(eq(s.bookings.status, "pending"), eq(s.approvalMatrix.approverId, user.id)))
    : [{ toApprove: 0 }];
  const myWaitTl = mine.filter((b) => ["pending", "revise"].includes(b.status)).length;
  const myWaitGa = mine.filter((b) => b.status === "approved").length;
  const myApproved = mine.filter((b) => ["assigned", "in_use"].includes(b.status)).length;

  type Tile = { label: string; value: number; desc: string; cta: string; href: string; tone: "slate" | "navy" | "brand" | "amber" | "red"; icon: React.ReactNode };
  const tiles: Tile[] = isGa
    ? [
        { label: "Approval Admin GA", value: toAssign, desc: "Disetujui Leader, menunggu Anda", cta: "Proses approval", href: "/penugasan", tone: "navy", icon: <ShieldCheck className="h-6 w-6" /> },
        { label: "Serah terima", value: todayCheckouts, desc: "Kendaraan keluar ±12 jam ke depan", cta: "Buka serah terima", href: "/serah-terima", tone: "brand", icon: <QrCode className="h-6 w-6" /> },
        { label: "Terlambat kembali", value: overdue.length, desc: "Melewati jadwal kembali", cta: "Lihat kendaraan", href: "/ketersediaan?status=overdue", tone: "red", icon: <AlarmClock className="h-6 w-6" /> },
      ]
    : [
        ...(isLeader ? [{ label: "Waiting for Approval", value: toApprove, desc: "Pengajuan tim menunggu keputusan Anda", cta: "Review pengajuan", href: "/approval", tone: "amber" as const, icon: <CheckSquare className="h-6 w-6" /> }] : []),
        ...(!isLeader ? [{ label: "Waiting for Approval TL", value: myWaitTl, desc: "Menunggu persetujuan TL", cta: "Lihat booking", href: "/booking?status=wait_tl", tone: "slate" as const, icon: <Send className="h-6 w-6" /> }] : []),
        { label: "Waiting for Approval GA", value: myWaitGa, desc: "Menunggu persetujuan Admin GA", cta: "Lihat booking", href: "/booking?status=wait_ga", tone: "navy", icon: <Clock className="h-6 w-6" /> },
        { label: "Approved", value: myApproved, desc: "Kendaraan & driver sudah ditugaskan", cta: "Lihat booking", href: "/booking?status=approved_u", tone: "brand", icon: <CarFront className="h-6 w-6" /> },
      ];
  const toneCls: Record<Tile["tone"], { border: string; icon: string; btn: string }> = {
    slate: { border: "border-l-slate-500", icon: "bg-slate-100 text-slate-600", btn: "bg-slate-600 hover:bg-slate-700" },
    navy: { border: "border-l-navy-600", icon: "bg-blue-50 text-navy-600", btn: "bg-navy-600 hover:bg-navy-700" },
    brand: { border: "border-l-brand-600", icon: "bg-brand-50 text-brand-700", btn: "bg-brand-700 hover:bg-brand-800" },
    amber: { border: "border-l-amber-500", icon: "bg-amber-50 text-amber-700", btn: "bg-amber-600 hover:bg-amber-700" },
    red: { border: "border-l-red-500", icon: "bg-red-50 text-red-600", btn: "bg-red-600 hover:bg-red-700" },
  };

  return (
    <>
      <section className="relative mb-6 overflow-hidden rounded-2xl border border-slate-200/80 bg-gradient-to-br from-white via-brand-50 to-[#dcebf8] px-6 py-7 shadow-[0_1px_3px_rgba(16,24,40,0.06)] sm:px-10">
        <svg className="pointer-events-none absolute bottom-0 right-0 h-full w-1/2 text-brand-700/10" viewBox="0 0 400 160" preserveAspectRatio="xMaxYMax meet" aria-hidden>
          <path fill="currentColor" d="M0 160V120h30V90h20v30h25V60h30v60h20V40h35v80h18V75h28v45h22V20h40v100h20V85h30v35h22V55h40v105z" />
        </svg>
        <h1 className="relative text-2xl font-black tracking-tight text-slate-900 sm:text-[32px]">Welcome, {user.name}!</h1>
        <div className="relative mt-5 flex flex-wrap gap-3">
          <Link href="/booking/baru" className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-brand-800"><CalendarPlus className="h-4 w-4" /> Buat booking</Link>
          {isGa && <Link href="/ketersediaan" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 shadow-sm hover:bg-slate-50"><CarFront className="h-4 w-4" /> Ketersediaan</Link>}
          <Link href="/booking" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 shadow-sm hover:bg-slate-50"><ClipboardList className="h-4 w-4" /> Booking saya</Link>
          {unrated && (
            <Link href={`/booking/${unrated.id}#rating`} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 shadow-sm hover:bg-slate-50">
              <Star className="h-4 w-4" /> Beri penilaian <span className="grid h-5 w-5 place-items-center rounded-full bg-amber-600 text-[11px] text-white">1</span>
            </Link>
          )}
        </div>
      </section>
      {sp.akses === "ditolak" && (
        <div className="mb-4">
          <Alert tone="red">Anda tidak punya akses ke halaman tersebut.</Alert>
        </div>
      )}
      {unrated && (
        <div className="mb-4">
          <Alert>
            Anda belum memberi penilaian untuk perjalanan <b>{unrated.code}</b>. Penilaian wajib diisi sebelum membuat booking baru.
          </Alert>
        </div>
      )}
      <div className={`grid gap-4 ${tiles.length === 4 ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3"}`}>
        {tiles.map((t) => (
          <div key={t.label} className={`flex gap-4 rounded-2xl border border-l-4 border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.06)] ${toneCls[t.tone].border}`}>
            <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${toneCls[t.tone].icon}`}>{t.icon}</span>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-black uppercase tracking-wide text-slate-800">{t.label}</div>
              <div className="text-4xl font-black leading-tight text-slate-900 tabular-nums">{t.value}</div>
              <div className="text-sm text-slate-600">{t.desc}</div>
              <Link href={t.href} className={`mt-3 inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-bold text-white ${toneCls[t.tone].btn}`}>
                {t.cta} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        ))}
      </div>

      {isGa && (<>
      <h2 className="mb-3 mt-8 text-sm font-black uppercase tracking-wider text-slate-500">Kondisi armada saat ini</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Kendaraan tersedia" value={count("available")} tone="emerald" href="/ketersediaan?status=available" />
        <Stat label="Sedang dipakai" value={inUse.length - overdue.length} tone="indigo" href="/ketersediaan?status=in_use" />
        <Stat label="Terlambat kembali" value={overdue.length} tone="red" href="/ketersediaan?status=overdue" />
        <Stat label="Dipesan" value={count("booked")} tone="sky" href="/ketersediaan?status=booked" />
        <Stat label="Perawatan" value={count("maintenance")} tone="amber" href="/ketersediaan?status=maintenance" />
        <Stat label="Driver tersedia" value={`${freeDrivers}/${snap.drivers.filter((d) => d.active).length}`} tone="violet" href="/ketersediaan?tab=driver" />
      </div>
      </>)}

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

        {isGa && <Card title="Terlambat kembali" action={<Link className={btn.ghost} href="/ketersediaan?status=overdue">Lihat</Link>}>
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
        </Card>}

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
      {isGa && <GaDashboard {...dashRange(sp)} />}
    </>
  );
}

function dashRange(sp: { dari?: string; sampai?: string }) {
  const today = jktDate();
  const ok = (d?: string) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= today;
  let from = ok(sp.dari) ? sp.dari! : today.slice(0, 8) + "01";
  let to = ok(sp.sampai) ? sp.sampai! : today;
  if (from > to) [from, to] = [to, from];
  return { from, to };
}
