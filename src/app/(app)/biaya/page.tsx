import { GaTabs } from "@/components/ga-tabs";
import Link from "next/link";
import { and, desc, eq, inArray } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { Table, td, Badge, btn, input } from "@/components/ui";
import { fmtDateTime, rupiah, num } from "@/lib/format";
import { reviewCost } from "./actions";

export const metadata = { title: "Verifikasi biaya" };

export default async function Costs({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const sp = await searchParams;
  await requireRole("admin_ga");
  const db = await getDb();
  const tab = sp.tab === "selesai" ? "selesai" : "review";
  const rows = await db
    .select({ c: s.tripCosts, b: s.bookings, plate: s.vehicles.plate, ref: s.vehicles.refKmPerLiter, name: s.users.name, voucher: s.vouchers.amount })
    .from(s.tripCosts)
    .innerJoin(s.bookings, eq(s.bookings.id, s.tripCosts.bookingId))
    .innerJoin(s.users, eq(s.users.id, s.bookings.requesterId))
    .leftJoin(s.vehicles, eq(s.vehicles.id, s.bookings.vehicleId))
    .leftJoin(s.vouchers, eq(s.vouchers.id, s.bookings.voucherId))
    .where(tab === "review" ? eq(s.tripCosts.status, "pending") : inArray(s.tripCosts.status, ["approved", "rejected"]))
    .orderBy(desc(s.tripCosts.submittedAt))
    .limit(tab === "review" ? 200 : 100);
  const ids = rows.map((r) => r.b.id);
  const hs = ids.length ? await db.select().from(s.handovers).where(and(inArray(s.handovers.bookingId, ids))) : [];
  const kmOf = (bid: number) => {
    const o = hs.find((h) => h.bookingId === bid && h.type === "checkout"), i = hs.find((h) => h.bookingId === bid && h.type === "checkin");
    return o && i ? i.odometer - o.odometer : 0;
  };
  return (
    <>
      <GaTabs active="biaya" />
      <div className="mb-4 flex gap-1 border-b border-slate-200">
        {[["review", "Melebihi plafon"], ["selesai", "Riwayat"]].map(([k, l]) => (
          <Link key={k} href={`/biaya?tab=${k}`} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === k ? "border-brand-700 text-brand-800" : "border-transparent text-slate-500"}`}>{l}</Link>
        ))}
      </div>
      <p className="mb-3 text-sm text-slate-500">Biaya perjalanan disetujui bersama perjalanannya (voucher BBM + plafon tol/parkir). Yang masih dalam plafon tercatat otomatis; di sini hanya yang melebihi plafon.</p>
      <Table head={["Booking", "Kendaraan", "Jarak", "BBM / voucher", "Tol, parkir, lain / plafon", "Total", tab === "review" ? "Keputusan" : "Status"]} empty={!rows.length}>
        {rows.map(({ c, b, plate, ref, name, voucher }) => {
          const km = kmOf(b.id);
          const kmpl = c.fuelLiters > 0 && km > 0 ? km / c.fuelLiters : null;
          const bad = kmpl != null && ref != null && kmpl < ref * 0.75;
          return (
            <tr key={c.id}>
              <td className={td}><Link href={`/booking/${b.id}`} className="font-medium text-brand-700 hover:underline">{b.code}</Link><div className="text-xs text-slate-500">{name} · {fmtDateTime(c.submittedAt)}</div></td>
              <td className={td}>{plate}</td>
              <td className={td}>{num(km)} km</td>
              <td className={td}><span className={c.fuel > (voucher ?? 0) ? "font-bold text-red-700" : ""}>{rupiah(c.fuel)}</span> <span className="text-xs text-slate-500">/ {rupiah(voucher ?? 0)}</span><div className="text-xs text-slate-500">{c.fuelLiters} L{kmpl ? ` · ${kmpl.toFixed(1)} km/L` : ""}</div>{bad && <Badge tone="red">Boros vs standar {ref} km/L</Badge>}</td>
              <td className={`${td} text-xs`}><span className={c.toll + c.parking + c.other > b.costAllowance ? "font-bold text-red-700" : ""}>{rupiah(c.toll + c.parking + c.other)}</span> / {rupiah(b.costAllowance)}<div className="text-slate-500">tol {rupiah(c.toll)} · parkir {rupiah(c.parking)} · lain {rupiah(c.other)}</div></td>
              <td className={`${td} font-medium`}>{rupiah(c.fuel + c.toll + c.parking + c.other)}</td>
              <td className={td}>
                {tab === "review" ? (
                  <form action={reviewCost} className="flex flex-wrap gap-1">
                    <input type="hidden" name="id" value={c.id} />
                    <input name="note" placeholder="Catatan" className={`${input} w-32! py-1! text-xs!`} />
                    <button name="decision" value="approved" className={btn.small}>Setujui</button>
                    <button name="decision" value="rejected" className={`${btn.small} text-red-700`}>Tolak</button>
                  </form>
                ) : (
                  <Badge tone={c.status === "approved" ? "emerald" : "red"}>{c.status === "approved" ? (c.reviewNote.startsWith("Otomatis") ? "Dalam plafon" : "Disetujui") : "Ditolak"}</Badge>
                )}
              </td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}
