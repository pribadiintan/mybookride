import Link from "next/link";
import { and, eq, sql } from "drizzle-orm";
import { requireUser, hasRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { SideNav, type NavItem } from "@/components/nav";
import { ROLE_LABEL } from "@/lib/format";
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
  const items: NavItem[] = [
    { href: "/", label: "Beranda" },
    { href: "/ketersediaan", label: "Ketersediaan" },
    { href: "/booking", label: "Booking saya" },
    { href: "/insiden", label: "Laporan insiden" },
  ];
  if (toApprove > 0 || hasRole(user, "leader", "leader_admin", "manajemen"))
    items.push({ href: "/approval", label: "Approval", badge: toApprove, group: "Persetujuan" });
  if (isGa)
    items.push(
      { href: "/penugasan", label: "Penugasan", badge: toAssign, group: "Operasional GA" },
      { href: "/serah-terima", label: "Serah terima (QR)", group: "Operasional GA" },
      { href: "/biaya", label: "Biaya perjalanan", badge: toReview, group: "Operasional GA" },
      { href: "/perawatan", label: "Perawatan & dokumen", group: "Operasional GA" },
      { href: "/master/kendaraan", label: "Kendaraan", group: "Data master" },
      { href: "/master/driver", label: "Driver", group: "Data master" },
      { href: "/master/voucher", label: "Voucher BBM", group: "Data master" }
    );
  if (hasRole(user, "admin_ga", "super_admin")) items.push({ href: "/master/karyawan", label: "Karyawan", group: "Data master" });
  if (hasRole(user, "super_admin")) items.push({ href: "/master/divisi", label: "Divisi & cost center", group: "Data master" }, { href: "/setelan", label: "Setelan", group: "Data master" });
  if (hasRole(user, "manajemen", "admin_ga", "super_admin"))
    items.push({ href: "/manajemen", label: "Dashboard manajemen", group: "Insight" }, { href: "/laporan", label: "Laporan", group: "Insight" });

  return (
    <div className="min-h-screen">
      <header className="no-print fixed inset-x-0 top-0 z-50 flex h-14 items-center justify-between gap-3 bg-teal-800 px-4 text-white shadow">
        <div className="flex items-center gap-3">
          <SideNav items={items} />
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <span className="grid h-7 w-7 place-items-center rounded-md bg-amber-400 text-sm font-bold text-teal-950">MB</span>
            <span>
              My<span className="text-amber-300">BookRide</span>
            </span>
          </Link>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <Link href="/notifikasi" className="relative rounded-md px-2 py-1 hover:bg-white/10" aria-label="Notifikasi">
            Notifikasi
            {unread > 0 && <span className="ml-1 rounded-full bg-amber-400 px-1.5 text-xs font-semibold text-amber-950">{unread}</span>}
          </Link>
          <div className="hidden text-right leading-tight sm:block">
            <div className="font-medium">{user.name}</div>
            <div className="text-xs text-teal-100/80">{user.roles.filter((r) => r !== "pemohon").map((r) => ROLE_LABEL[r]).join(", ") || "Pemohon"}</div>
          </div>
          <form action={logout}>
            <button className="rounded-md border border-white/30 px-2.5 py-1 hover:bg-white/10">Keluar</button>
          </form>
        </div>
      </header>
      <main className="px-4 pb-12 pt-20 lg:pl-64 lg:pr-6">
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>
    </div>
  );
}
