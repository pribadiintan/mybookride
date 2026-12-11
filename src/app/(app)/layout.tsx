import Link from "next/link";
import { and, eq, sql } from "drizzle-orm";
import { requireUser, hasRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { SideNav, type NavItem } from "@/components/nav";
import { roleName } from "@/lib/format";
import { Logo } from "@/components/logo";
import { Bell, LogOut } from "lucide-react";
import { dailyReminders } from "@/lib/domain";
import { getSettings } from "@/lib/settings";
import { logout } from "../login/actions";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const db = await getDb();
  await dailyReminders(user, await getSettings()).catch(() => {});
  const [[{ unread }], [{ toApprove }], [{ toAssign }], [{ toReview }]] = await Promise.all([
    db.select({ unread: sql<number>`count(*)::int` }).from(s.notifications).where(and(eq(s.notifications.userId, user.id), eq(s.notifications.read, false))),
    db
      .select({ toApprove: sql<number>`count(*)::int` })
      .from(s.bookings)
      .innerJoin(s.approvalMatrix, and(eq(s.approvalMatrix.divisionId, s.bookings.divisionId), eq(s.approvalMatrix.level, s.bookings.currentLevel)))
      .where(and(eq(s.bookings.status, "pending"), eq(s.approvalMatrix.approverId, user.id))),
    db.select({ toAssign: sql<number>`count(*)::int` }).from(s.bookings).where(eq(s.bookings.status, "approved")),
    db.select({ toReview: sql<number>`count(*)::int` }).from(s.tripCosts).where(eq(s.tripCosts.status, "pending")),
  ]);
  const isGa = hasRole(user, "admin_ga");
  const isLeader = hasRole(user, "leader");
  const [div] = user.divisionId ? await db.select().from(s.divisions).where(eq(s.divisions.id, user.divisionId)) : [];
  const driverOnly = user.roles.includes("driver") && !isGa && !isLeader && !user.roles.includes("pemohon");
  const items: NavItem[] = driverOnly
    ? [{ href: "/tugas", label: "Tugas Saya", icon: "handover" }]
    : [
        { href: "/", label: "Beranda", icon: "home" },
        { href: "/booking/baru", label: "Buat Booking", icon: "booking_new" },
        { href: "/booking", label: "Booking Saya", icon: "booking" },
      ];
  if (isLeader || toApprove > 0) items.push({ href: "/approval", label: "Approval Leader", icon: "approval", badge: toApprove });
  if (isGa)
    items.push(
      { href: "/penugasan", label: "Approval Admin GA", icon: "ga", badge: toAssign },
      { href: "/ketersediaan", label: "Ketersediaan", icon: "availability" },
      { href: "/serah-terima", label: "Serah Terima (QR)", icon: "handover" },
      { href: "/biaya", label: "Biaya Perjalanan", icon: "cost", badge: toReview },
      { href: "/perawatan", label: "Perawatan & Dokumen", icon: "maintenance" },
      { href: "/manajemen", label: "Dashboard", icon: "dashboard" }
    );
  items.push({ href: "/insiden", label: "Laporan Insiden", icon: "incident" });
  if (isGa)
    items.push({
      href: "#master", label: "Master", icon: "master",
      children: [
        { href: "/master/kendaraan", label: "Kendaraan" },
        { href: "/master/driver", label: "Driver" },
        { href: "/master/voucher", label: "Voucher BBM" },
        { href: "/master/karyawan", label: "Karyawan & Peran" },
        { href: "/master/divisi", label: "Divisi & Cost Center" },
        { href: "/setelan", label: "Setelan Aplikasi" },
      ],
    });
  const initials = user.name.split(" ").map((x) => x[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="min-h-screen">
      <header className="no-print fixed inset-x-0 top-0 z-50 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 lg:px-6">
        <div className="flex items-center gap-3">
          <SideNav items={items} profile={{ name: user.name, empNo: user.empNo, email: user.email, division: div ? div.name : "-", role: roleName(user.roles) }} />
          <Link href="/" aria-label="Beranda MyBookRide"><Logo /></Link>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Link href="/notifikasi" className="relative grid h-10 w-10 place-items-center rounded-full text-slate-600 hover:bg-slate-100" aria-label={`Notifikasi${unread ? `, ${unread} belum dibaca` : ""}`}>
            <Bell className="h-5 w-5" aria-hidden />
            {unread > 0 && <span className="absolute right-1 top-1 min-w-[18px] rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-[18px] text-white">{unread > 99 ? "99+" : unread}</span>}
          </Link>
          <div className="hidden items-center gap-2 sm:flex">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-800">{initials}</span>
            <span className="leading-tight">
              <span className="block font-bold text-slate-800">{user.name}</span>
              <span className="block text-xs text-slate-500">{roleName(user.roles)}</span>
            </span>
          </div>
          <form action={logout}>
            <button className="ml-1 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-50">
              <LogOut className="h-4 w-4" aria-hidden /> Keluar
            </button>
          </form>
        </div>
      </header>
      <main className="px-4 pb-12 pt-24 lg:pl-[312px] lg:pr-8">
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>
    </div>
  );
}
