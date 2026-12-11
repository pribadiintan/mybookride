import Link from "next/link";
import { and, eq, inArray, lte, sql } from "drizzle-orm";
import { getDb, schema as s } from "@/db";

/** Tabs for the merged "Approval Admin GA" menu: trips, vehicle handover, trip costs. */
export async function GaTabs({ active }: { active: "perjalanan" | "serah" | "biaya" | "voucher" }) {
  const db = await getDb();
  const horizon = new Date(Date.now() + 24 * 3600_000);
  const [[a], [h], [c]] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(s.bookings).where(eq(s.bookings.status, "approved")),
    db.select({ n: sql<number>`count(*)::int` }).from(s.bookings).where(and(inArray(s.bookings.status, ["assigned", "in_use"]), lte(s.bookings.startAt, horizon))),
    db.select({ n: sql<number>`count(*)::int` }).from(s.tripCosts).where(eq(s.tripCosts.status, "pending")),
  ]);
  const tabs = [
    { k: "perjalanan", href: "/penugasan", label: "Approval Perjalanan", n: a.n },
    { k: "serah", href: "/serah-terima", label: "Serah Terima Kendaraan", n: h.n },
    { k: "biaya", href: "/biaya", label: "Biaya Perjalanan", n: c.n },
    { k: "voucher", href: "/voucher", label: "Voucher BBM", n: 0 },
  ];
  return (
    <>
      <h1 className="mb-4 text-2xl font-black tracking-tight text-slate-900">Approval Admin GA</h1>
      <nav className="mb-5 flex flex-wrap gap-1 border-b border-slate-200" aria-label="Approval Admin GA">
        {tabs.map((t) => (
          <Link
            key={t.k}
            href={t.href}
            className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-bold ${t.k === active ? "border-brand-700 text-brand-800" : "border-transparent text-slate-500 hover:text-slate-800"}`}
          >
            {t.label}
            {t.n > 0 && <span className={`rounded-full px-2 py-0.5 text-[11px] ${t.k === active ? "bg-brand-700 text-white" : "bg-slate-200 text-slate-700"}`}>{t.n}</span>}
          </Link>
        ))}
      </nav>
    </>
  );
}
