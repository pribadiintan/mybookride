import "server-only";
import { and, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import type { AppSettings } from "./settings-defaults";
import { fromJkt, jktDate, rupiah, num, addDays } from "./format";
import { sameDestination } from "./assign";

export function monthRange(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const start = `${ym}-01`;
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  return { start, next, from: fromJkt(start), to: fromJkt(next) };
}
export function shiftMonth(ym: string, d: number) {
  const [y, m] = ym.split("-").map(Number);
  const t = y * 12 + (m - 1) + d;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
export const monthLabel = (ym: string) => `${MONTHS[Number(ym.slice(5)) - 1]} ${ym.slice(0, 4)}`;

export async function loadPeriod(fromD: Date, toD: Date) {
  const db = await getDb();
  const bookings = await db
    .select({
      id: s.bookings.id, code: s.bookings.code, status: s.bookings.status, divisionId: s.bookings.divisionId, vehicleId: s.bookings.vehicleId, driverId: s.bookings.driverId,
      startAt: s.bookings.startAt, endAt: s.bookings.endAt, createdAt: s.bookings.createdAt, destination: s.bookings.destination, passengers: s.bookings.passengers,
      ratingDriver: s.bookings.ratingDriver, ratingGa: s.bookings.ratingGa, tripLeadId: s.bookings.tripLeadId,
    })
    .from(s.bookings)
    .where(and(gte(s.bookings.startAt, fromD), lt(s.bookings.startAt, toD)));
  const ids = bookings.map((b) => b.id);
  const chunk = async <T,>(f: (c: number[]) => Promise<T[]>) => {
    const out: T[] = [];
    for (let i = 0; i < ids.length; i += 2000) out.push(...(await f(ids.slice(i, i + 2000))));
    return out;
  };
  const [costs, hands, approvals] = await Promise.all([
    chunk((c) => db.select().from(s.tripCosts).where(and(inArray(s.tripCosts.bookingId, c), inArray(s.tripCosts.status, ["approved", "pending"])))),
    chunk((c) => db.select({ bookingId: s.handovers.bookingId, type: s.handovers.type, odometer: s.handovers.odometer, at: s.handovers.at }).from(s.handovers).where(inArray(s.handovers.bookingId, c))),
    chunk((c) => db.select({ bookingId: s.approvals.bookingId, level: s.approvals.level, decision: s.approvals.decision, decidedAt: s.approvals.decidedAt }).from(s.approvals).where(inArray(s.approvals.bookingId, c))),
  ]);
  return { bookings, costs, hands, approvals };
}

/** Insights for an inclusive date range (YYYY-MM-DD, Jakarta). */
export async function managementInsights(range: { from: string; to: string }, settings: AppSettings) {
  const db = await getDb();
  const start = range.from;
  const next = addDays(range.to, 1);
  const from = fromJkt(start), to = fromJkt(next);
  const ym = range.to.slice(0, 7);
  const now = new Date();
  const effTo = to < now ? to : now;
  const days = Math.max(1, (effTo.getTime() - from.getTime()) / 86400000);
  const [vehicles, drivers, divisions] = await Promise.all([
    db.select().from(s.vehicles),
    db.select().from(s.drivers),
    db.select().from(s.divisions),
  ]);
  const activeV = vehicles.filter((v) => v.active);
  const { bookings, costs, hands, approvals } = await loadPeriod(from, to);
  const maint = await db.select().from(s.maintenance).where(and(gte(s.maintenance.startDate, start), lt(s.maintenance.startDate, next)));
  const vMap = new Map(vehicles.map((v) => [v.id, v]));
  const costBy = new Map<number, (typeof costs)[number]>();
  costs.forEach((c) => costBy.set(c.bookingId, c));
  const kmBy = new Map<number, number>();
  const outBy = new Map<number, number>(), inBy = new Map<number, { odo: number; at: Date }>();
  hands.forEach((h) => (h.type === "checkout" ? outBy.set(h.bookingId, h.odometer) : inBy.set(h.bookingId, { odo: h.odometer, at: h.at })));
  inBy.forEach((v, k) => outBy.has(k) && kmBy.set(k, v.odo - outBy.get(k)!));

  const trips = bookings.filter((b) => ["returned", "in_use"].includes(b.status) && b.vehicleId);
  const done = bookings.filter((b) => b.status === "returned");
  const opHours = (() => {
    const [a] = settings.operatingStart.split(":").map(Number), [b] = settings.operatingEnd.split(":").map(Number);
    return Math.max(1, b - a);
  })();

  // variable costs
  let fuel = 0, toll = 0, parking = 0, other = 0, liters = 0;
  const byDiv = new Map<number, { cost: number; trips: number; km: number }>();
  const perVehicle = new Map<number, { hours: number; trips: number; km: number; liters: number; fuel: number; cost: number }>();
  const perDriver = new Map<number, { hours: number; trips: number }>();
  // carpool: a trip shared by several bookings is one vehicle run; its cost is split over divisions by passengers
  const groupPax = new Map<number, number>();
  trips.forEach((b) => b.tripLeadId && groupPax.set(b.tripLeadId, (groupPax.get(b.tripLeadId) || 0) + b.passengers));
  for (const b of trips) {
    const lead = b.tripLeadId ?? b.id;
    const isLead = lead === b.id;
    const c = costBy.get(lead);
    const tripKm = kmBy.get(lead) ?? kmBy.get(b.id) ?? 0;
    const tripCost = c ? c.fuel + c.toll + c.parking + c.other : 0;
    const share = b.tripLeadId ? b.passengers / (groupPax.get(lead) || b.passengers) : 1;
    if (c && isLead) { fuel += c.fuel; toll += c.toll; parking += c.parking; other += c.other; liters += c.fuelLiters; }
    const d = byDiv.get(b.divisionId) || { cost: 0, trips: 0, km: 0 };
    d.cost += tripCost * share; d.trips++; d.km += tripKm * share; byDiv.set(b.divisionId, d);
    if (!isLead) continue; // vehicle & driver time counted once per trip
    const km = tripKm, tc = tripCost;
    const h = Math.min(24 * 7, (Math.min(b.endAt.getTime(), effTo.getTime()) - b.startAt.getTime()) / 3600000);
    const hrsOp = Math.min(h, Math.ceil(h / 24) * opHours);
    const pv = perVehicle.get(b.vehicleId!) || { hours: 0, trips: 0, km: 0, liters: 0, fuel: 0, cost: 0 };
    pv.hours += Math.max(0, hrsOp); pv.trips++; pv.km += km; pv.liters += c?.fuelLiters || 0; pv.fuel += c?.fuel || 0; pv.cost += tc;
    perVehicle.set(b.vehicleId!, pv);
    if (b.driverId) {
      const pd = perDriver.get(b.driverId) || { hours: 0, trips: 0 };
      pd.hours += Math.max(0, h > 12 ? Math.ceil(h / 24) * 9 : h); pd.trips++;
      perDriver.set(b.driverId, pd);
    }
  }
  const variable = fuel + toll + parking + other;
  // all workshop costs live in maintenance (incl. repairs from incident reports): one source, no double count.
  // Only work that has started counts as spent; pajak/KIR are statutory fees, reported separately.
  const spent = maint.filter((m) => m.status !== "scheduled");
  const workshop = spent.filter((m) => m.type !== "pajak" && m.type !== "kir");
  const incidentCost = workshop.filter((m) => m.incidentId).reduce((a, m) => a + m.cost, 0);
  const routineMaint = workshop.filter((m) => !m.incidentId).reduce((a, m) => a + m.cost, 0);
  const maintCost = routineMaint + incidentCost;
  const taxCost = spent.filter((m) => m.type === "pajak" || m.type === "kir").reduce((a, m) => a + m.cost, 0);
  // fixed costs and budgets are monthly: prorate to the number of days in the range (up to today)
  const monthFrac = days / 30.44;
  const fixed = Math.round(activeV.reduce((a, v) => a + v.monthlyFixedCost, 0) * monthFrac);
  const opex = variable + maintCost + fixed;
  const totalKm = [...kmBy.entries()].filter(([k]) => trips.some((t) => t.id === k && (t.tripLeadId ?? t.id) === k)).reduce((a, [, v]) => a + v, 0);

  // utilization
  let workdays = 0;
  for (let t = from.getTime(); t < effTo.getTime(); t += 86400000) {
    const dow = new Date(t + 12 * 3600000).getUTCDay();
    if (dow !== 0 && dow !== 6) workdays++;
  }
  const availHours = Math.max(1, workdays) * opHours;
  const util = activeV
    .map((v) => ({ v, ...(perVehicle.get(v.id) || { hours: 0, trips: 0, km: 0, liters: 0, fuel: 0, cost: 0 }) }))
    .map((x) => ({ ...x, pct: Math.min(100, (x.hours / availHours) * 100) }));
  const avgUtil = util.reduce((a, x) => a + x.pct, 0) / Math.max(1, util.length);
  const low = util.filter((x) => x.pct < settings.lowUtilizationPct).sort((a, b) => a.pct - b.pct);
  // peak concurrent vehicles (per hour slot)
  const slots = new Map<number, number>();
  trips.forEach((b) => {
    for (let t = Math.floor(b.startAt.getTime() / 3600000); t < Math.ceil(Math.min(b.endAt.getTime(), effTo.getTime()) / 3600000); t++) slots.set(t, (slots.get(t) || 0) + 1);
  });
  const peak = Math.max(0, ...slots.values());
  const needed = Math.ceil(peak * 1.2);
  const reducible = Math.max(0, Math.min(low.length, activeV.length - needed));
  const reduceSet = low.slice(0, reducible);
  const reduceSaving = reduceSet.reduce((a, x) => a + x.v.monthlyFixedCost, 0);

  // fuel efficiency
  const fuelEff = util
    .filter((x) => x.liters > 5 && x.km > 30)
    .map((x) => {
      const kmpl = x.km / x.liters;
      const expectedL = x.km / x.v.refKmPerLiter;
      const wasteL = Math.max(0, x.liters - expectedL);
      return { ...x, kmpl, ref: x.v.refKmPerLiter, ratio: kmpl / x.v.refKmPerLiter, waste: wasteL * settings.fuelPricePerLiter };
    })
    .filter((x) => x.ratio < 0.8)
    .sort((a, b) => b.waste - a.waste);
  const fuelWaste = fuelEff.reduce((a, x) => a + x.waste, 0);

  // drivers
  const activeD = drivers.filter((d) => d.active);
  const dUtil = activeD.map((d) => ({ d, ...(perDriver.get(d.id) || { hours: 0, trips: 0 }) }));
  const avgDh = dUtil.reduce((a, x) => a + x.hours, 0) / Math.max(1, dUtil.length);
  const overloaded = dUtil.filter((x) => x.hours > avgDh * 1.4).sort((a, b) => b.hours - a.hours);
  const underloaded = dUtil.filter((x) => x.hours < avgDh * 0.5).sort((a, b) => a.hours - b.hours);

  // carpool realised: bookings that actually shared a vehicle
  const leads = new Map<number, number>();
  trips.forEach((b) => b.tripLeadId && leads.set(b.tripLeadId, (leads.get(b.tripLeadId) || 0) + 1));
  const carpoolDone = { trips: leads.size, bookings: [...leads.values()].reduce((a, n) => a + n, 0), saved: [...leads.values()].reduce((a, n) => a + n - 1, 0) };
  // carpool potential
  const win = settings.carpoolWindowMin * 60000;
  const sorted = [...done].filter((b) => !b.tripLeadId).sort((a, b) => +a.startAt - +b.startAt);
  const used = new Set<number>();
  let carpoolPairs = 0, carpoolSaving = 0;
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i];
    if (used.has(a.id)) continue;
    for (let j = i + 1; j < sorted.length && sorted[j].startAt.getTime() - a.startAt.getTime() <= win; j++) {
      const b = sorted[j];
      if (used.has(b.id) || a.vehicleId === b.vehicleId) continue;
      if (Math.abs(+a.endAt - +b.endAt) > win) continue; // returning at very different times cannot share
      if (sameDestination(a.destination, b.destination) && a.passengers + b.passengers <= 7) {
        used.add(a.id); used.add(b.id);
        carpoolPairs++;
        const ca = costBy.get(a.id), cb = costBy.get(b.id);
        const ta = ca ? ca.fuel + ca.toll + ca.parking : 0, tb = cb ? cb.fuel + cb.toll + cb.parking : 0;
        carpoolSaving += Math.min(ta, tb);
        break;
      }
    }
  }

  // approval speed
  const finalApprove = new Map<number, Date>();
  approvals.filter((a) => a.decision === "approved").forEach((a) => {
    const cur = finalApprove.get(a.bookingId);
    if (!cur || a.decidedAt > cur) finalApprove.set(a.bookingId, a.decidedAt);
  });
  const leadTimes = bookings.filter((b) => finalApprove.has(b.id)).map((b) => (finalApprove.get(b.id)!.getTime() - b.createdAt.getTime()) / 3600000);
  const avgApprovalH = leadTimes.reduce((a, x) => a + x, 0) / Math.max(1, leadTimes.length);
  const [{ stale }] = await db
    .select({ stale: sql<number>`count(*)::int` })
    .from(s.bookings)
    .where(and(eq(s.bookings.status, "pending"), lt(s.bookings.updatedAt, new Date(now.getTime() - settings.staleApprovalDays * 86400000))));
  const cancelled = bookings.filter((b) => b.status === "cancelled").length;
  const rejected = bookings.filter((b) => b.status === "rejected").length;
  const lateReturns = done.filter((b) => {
    const i = inBy.get(b.id);
    return i && i.at.getTime() > b.endAt.getTime() + 30 * 60000;
  }).length;

  // highest maintenance cost per vehicle in the selected range
  const maint6 = await db.select({ vehicleId: s.maintenance.vehicleId, cost: s.maintenance.cost, type: s.maintenance.type }).from(s.maintenance).where(and(gte(s.maintenance.startDate, start), lt(s.maintenance.startDate, next), sql`status <> 'scheduled'`));
  const mBy = new Map<number, number>();
  maint6.filter((m) => m.type !== "pajak" && m.type !== "kir").forEach((m) => mBy.set(m.vehicleId, (mBy.get(m.vehicleId) || 0) + m.cost));
  const heavyMaint = [...mBy.entries()]
    .map(([id, cost]) => ({ v: vMap.get(id)!, cost }))
    .filter((x) => x.v?.active)
    .sort((a, b) => b.cost - a.cost)
    .slice(0, 8);

  // vouchers expired this month
  const [vx] = await db
    .select({ n: sql<number>`count(*)::int`, amt: sql<number>`coalesce(sum(amount),0)::bigint` })
    .from(s.vouchers)
    .where(and(sql`${s.vouchers.bookingId} is null`, gte(s.vouchers.validTo, start), lt(s.vouchers.validTo, next), lt(s.vouchers.validTo, jktDate(now))));

  // division vs budget
  const divRows = divisions
    .map((d) => {
      const x = byDiv.get(d.id) || { cost: 0, trips: 0, km: 0 };
      return { d, ...x, budget: Math.round(d.monthlyBudget * monthFrac), pct: d.monthlyBudget ? (x.cost / (d.monthlyBudget * monthFrac)) * 100 : 0 };
    })
    .sort((a, b) => b.cost - a.cost);

  // ratings
  const rd = done.filter((b) => b.ratingDriver).map((b) => b.ratingDriver!);
  const rg = done.filter((b) => b.ratingGa).map((b) => b.ratingGa!);
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

  const costPerKm = totalKm ? (variable + maintCost) / totalKm : 0;

  // insight highlights (rule based, no AI): short title + key number + one-line action
  type Insight = { tone: "red" | "amber" | "emerald" | "sky"; icon: string; title: string; value: string; text: string };
  const insights: Insight[] = [];
  const activeDrivers = activeD.length;
  const overBudget = divRows.filter((d) => d.budget > 0 && d.pct > 100);
  if (overBudget.length)
    insights.push({ tone: "red", icon: "budget", title: "Divisi melebihi anggaran", value: `${overBudget.length} divisi`, text: overBudget.map((d) => `${d.d.code} ${Math.round(d.pct)}%`).join(" · ") });
  if (fuelWaste > 0)
    insights.push({ tone: "red", icon: "fuel", title: "BBM boros", value: rupiah(fuelWaste), text: `${fuelEff.length} kendaraan ≥20% di atas standar konsumsi. Cek mesin & pola berkendara.` });
  if (reducible > 0)
    insights.push({ tone: "amber", icon: "car", title: "Armada berlebih", value: `${reducible} unit`, text: `Bisa dikurangi, hemat ±${rupiah(reduceSaving)}/bulan. Puncak pemakaian hanya ${peak} unit.` });
  if (carpoolPairs > 0)
    insights.push({ tone: "sky", icon: "carpool", title: "Peluang gabung perjalanan", value: rupiah(carpoolSaving), text: `${carpoolPairs} pasang perjalanan ke tujuan sama, jam berangkat & pulang ≤${settings.carpoolWindowMin} menit, belum digabung.` });
  if (carpoolDone.trips > 0)
    insights.push({ tone: "emerald", icon: "carpool", title: "Sudah digabung", value: `${carpoolDone.saved} trip hemat`, text: `${carpoolDone.bookings} booking berangkat dalam ${carpoolDone.trips} kendaraan, bukan ${carpoolDone.bookings}.` });
  if (peak >= activeDrivers * 0.9)
    insights.push({ tone: "sky", icon: "driver", title: "Driver jadi batas kapasitas", value: `${peak}/${activeDrivers}`, text: "Puncak pemakaian ≈ jumlah driver aktif. Tambah driver atau dorong setir sendiri, bukan tambah mobil." });
  if (heavyMaint[0])
    insights.push({ tone: "amber", icon: "wrench", title: "Perawatan termahal", value: rupiah(heavyMaint[0].cost), text: `${heavyMaint[0].v.plate} (${heavyMaint[0].v.year}). Bandingkan dengan biaya ganti unit.` });
  if (overloaded.length && underloaded.length)
    insights.push({ tone: "sky", icon: "load", title: "Beban driver tidak merata", value: `${overloaded.length} vs ${underloaded.length}`, text: `${overloaded.length} driver >140% rata-rata, ${underloaded.length} driver <50%. Ratakan penugasan.` });
  if (stale > 0) insights.push({ tone: "amber", icon: "clock", title: "Approval tertunda", value: `${stale} pengajuan`, text: `Menunggu >${settings.staleApprovalDays} hari. Rata-rata approval ${num(avgApprovalH, 1)} jam.` });
  if (Number(vx?.amt) > 0) insights.push({ tone: "amber", icon: "voucher", title: "Voucher BBM hangus", value: rupiah(Number(vx.amt)), text: `${vx.n} voucher kedaluwarsa tanpa terpakai. Sesuaikan pengadaan.` });
  if (!insights.length) insights.push({ tone: "emerald", icon: "ok", title: "Semua aman", value: "✓", text: "Tidak ada temuan menonjol untuk periode ini." });

  return {
    ym, days, opex, variable, fuel, toll, parking, other, liters, maintCost, routineMaint, taxCost, incidentCost, fixed, totalKm, costPerKm,
    trips: trips.length, totalBookings: bookings.length, cancelled, rejected, lateReturns, avgApprovalH, stale,
    avgUtil, low, peak, reducible, reduceSaving, util, fuelEff, fuelWaste, dUtil, avgDh, overloaded, underloaded,
    carpoolPairs, carpoolSaving, carpoolDone, heavyMaint, divRows, ratingDriver: avg(rd), ratingGa: avg(rg), insights, activeVehicles: activeV.length,
  };
}

export async function opexTrend(endYm: string, months = 6) {
  const db = await getDb();
  const out: { ym: string; variable: number; maint: number; fixed: number }[] = [];
  const vehicles = await db.select({ f: s.vehicles.monthlyFixedCost, a: s.vehicles.active }).from(s.vehicles);
  const fixed = vehicles.filter((v) => v.a).reduce((a, v) => a + v.f, 0);
  for (let i = months - 1; i >= 0; i--) {
    const ym = shiftMonth(endYm, -i);
    const { start, next, from, to } = monthRange(ym);
    const [[c], [m]] = await Promise.all([
      db
        .select({ v: sql<number>`coalesce(sum(${s.tripCosts.fuel} + ${s.tripCosts.toll} + ${s.tripCosts.parking} + ${s.tripCosts.other}),0)::bigint` })
        .from(s.tripCosts)
        .innerJoin(s.bookings, eq(s.bookings.id, s.tripCosts.bookingId))
        .where(and(inArray(s.tripCosts.status, ["approved", "pending"]), gte(s.bookings.startAt, from), lt(s.bookings.startAt, to))),
      db.select({ v: sql<number>`coalesce(sum(cost),0)::bigint` }).from(s.maintenance).where(and(gte(s.maintenance.startDate, start), lt(s.maintenance.startDate, next), sql`type not in ('pajak','kir') and status <> 'scheduled'`)),
    ]);
    const now = new Date();
    const frac = to < now ? 1 : Math.max(0, (now.getTime() - from.getTime()) / (to.getTime() - from.getTime()));
    out.push({ ym, variable: Number(c.v), maint: Number(m.v), fixed: Math.round(fixed * frac) });
  }
  return out;
}

/** OPEX split by bucket over the selected range: daily (≤14 days), weekly (≤98 days) or monthly. */
export async function opexSeries(range: { from: string; to: string }) {
  const db = await getDb();
  const vehicles = await db.select({ f: s.vehicles.monthlyFixedCost, a: s.vehicles.active }).from(s.vehicles);
  const fixedMonthly = vehicles.filter((v) => v.a).reduce((a, v) => a + v.f, 0);
  const span = Math.round((fromJkt(addDays(range.to, 1)).getTime() - fromJkt(range.from).getTime()) / 86400000);
  const unit: "hari" | "minggu" | "bulan" = span <= 14 ? "hari" : span <= 98 ? "minggu" : "bulan";
  const buckets: { start: string; next: string; label: string }[] = [];
  let cur = range.from;
  const end = addDays(range.to, 1);
  const dow = (d: string) => new Date(d + "T00:00:00Z").getUTCDay();
  const dd = (d: string) => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3)}`;
  while (cur < end) {
    let nx = unit === "hari" ? addDays(cur, 1) : unit === "minggu" ? addDays(cur, 7 - ((dow(cur) + 6) % 7)) : shiftMonth(cur.slice(0, 7), 1) + "-01";
    if (nx > end) nx = end;
    const label = unit === "bulan" ? monthLabel(cur.slice(0, 7)).replace(/ (\d{2})(\d{2})$/, " '$2") : unit === "hari" ? dd(cur) : `${dd(cur)}–${dd(addDays(nx, -1))}`;
    buckets.push({ start: cur, next: nx, label });
    cur = nx;
  }
  const now = new Date();
  return {
    unit,
    rows: await Promise.all(
      buckets.map(async (b) => {
        const from = fromJkt(b.start), to = fromJkt(b.next);
        const [[c], [m]] = await Promise.all([
          db
            .select({ v: sql<number>`coalesce(sum(${s.tripCosts.fuel} + ${s.tripCosts.toll} + ${s.tripCosts.parking} + ${s.tripCosts.other}),0)::bigint` })
            .from(s.tripCosts)
            .innerJoin(s.bookings, eq(s.bookings.id, s.tripCosts.bookingId))
            .where(and(inArray(s.tripCosts.status, ["approved", "pending"]), gte(s.bookings.startAt, from), lt(s.bookings.startAt, to))),
          db.select({ v: sql<number>`coalesce(sum(cost),0)::bigint` }).from(s.maintenance).where(and(gte(s.maintenance.startDate, b.start), lt(s.maintenance.startDate, b.next), sql`type not in ('pajak','kir') and status <> 'scheduled'`)),
        ]);
        const effTo = to < now ? to : now;
        const days = Math.max(0, (effTo.getTime() - from.getTime()) / 86400000);
        return { key: b.start, label: b.label, variable: Number(c.v), maint: Number(m.v), fixed: Math.round((fixedMonthly * days) / 30.44), running: to > now };
      })
    ),
  };
}
