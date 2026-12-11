import "server-only";
import { cache } from "react";
import { and, eq, inArray, lt, gt, lte, gte, sql, or } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { jktDate, addDays, SHIFT_HOURS, jktHour } from "./format";
import type { AppSettings } from "./settings-defaults";

export const ACTIVE_USE = ["assigned", "in_use"] as const;

export type DocFlag = { key: string; label: string; date: string | null; state: "ok" | "soon" | "expired" };

export function docFlags(v: typeof s.vehicles.$inferSelect, reminderDays: number, today = jktDate()): DocFlag[] {
  const soon = addDays(today, reminderDays);
  const st = (d: string | null): DocFlag["state"] => (!d ? "ok" : d < today ? "expired" : d <= soon ? "soon" : "ok");
  const flags: DocFlag[] = [
    { key: "tax", label: "Pajak tahunan", date: v.taxDue, state: st(v.taxDue) },
    { key: "tax5", label: "Pajak 5 tahunan", date: v.tax5Due, state: st(v.tax5Due) },
  ];
  if (v.kirDue) flags.push({ key: "kir", label: "KIR", date: v.kirDue, state: st(v.kirDue) });
  flags.push({ key: "service", label: "Servis berkala", date: v.serviceDueDate, state: st(v.serviceDueDate) });
  if (v.serviceDueKm != null) {
    const left = v.serviceDueKm - v.odometer;
    flags.push({ key: "service_km", label: `Servis per km (${v.serviceDueKm.toLocaleString("id-ID")} km)`, date: null, state: left <= 0 ? "expired" : left <= 1000 ? "soon" : "ok" });
  }
  return flags;
}
/** Docs that legally block use (tax/KIR), not service */
export const hasBlockingDocs = (flags: DocFlag[]) => flags.some((f) => ["tax", "tax5", "kir"].includes(f.key) && f.state === "expired");

export type VehicleState =
  | { code: "inactive"; label: string }
  | { code: "maintenance"; label: string; until: string }
  | { code: "in_use"; label: string; booking: BookingLite; overdue: boolean }
  | { code: "booked"; label: string; booking: BookingLite }
  | { code: "available"; label: string; next?: BookingLite };

export type BookingLite = {
  id: number;
  code: string;
  startAt: Date;
  endAt: Date;
  status: string;
  requesterName: string;
  destination: string;
  driverId: number | null;
};

export async function loadActiveBookings(from: Date, to: Date) {
  const db = await getDb();
  return db
    .select({
      id: s.bookings.id,
      code: s.bookings.code,
      startAt: s.bookings.startAt,
      endAt: s.bookings.endAt,
      status: s.bookings.status,
      vehicleId: s.bookings.vehicleId,
      driverId: s.bookings.driverId,
      destination: s.bookings.destination,
      requesterName: s.users.name,
    })
    .from(s.bookings)
    .innerJoin(s.users, eq(s.users.id, s.bookings.requesterId))
    .where(
      or(
        and(inArray(s.bookings.status, ["assigned", "in_use"]), lt(s.bookings.startAt, to), gt(s.bookings.endAt, from)),
        // in_use overdue bookings still hold the vehicle
        and(eq(s.bookings.status, "in_use"), lte(s.bookings.endAt, from))
      )
    );
}

export async function loadMaintenance(fromDate: string, toDate: string) {
  const db = await getDb();
  return db
    .select()
    .from(s.maintenance)
    .where(and(inArray(s.maintenance.status, ["scheduled", "in_progress"]), lte(s.maintenance.startDate, toDate), gte(s.maintenance.endDate, fromDate)));
}

export function vehicleStateNow(
  v: typeof s.vehicles.$inferSelect,
  bookings: Awaited<ReturnType<typeof loadActiveBookings>>,
  maint: (typeof s.maintenance.$inferSelect)[],
  now = new Date()
): VehicleState {
  if (!v.active) return { code: "inactive", label: "Nonaktif" };
  const today = jktDate(now);
  const m = maint.find((x) => x.vehicleId === v.id && x.startDate <= today && x.endDate >= today);
  if (m) return { code: "maintenance", label: "Perawatan", until: m.endDate };
  const mine = bookings.filter((b) => b.vehicleId === v.id);
  const using = mine.find((b) => b.status === "in_use");
  if (using) {
    const overdue = using.endAt < now;
    return { code: "in_use", label: overdue ? "Terlambat kembali" : "Sedang dipakai", booking: using, overdue };
  }
  const cur = mine.find((b) => b.status === "assigned" && b.startAt <= now && b.endAt > now);
  if (cur) return { code: "booked", label: "Dipesan (menunggu serah terima)", booking: cur };
  const next = mine.filter((b) => b.startAt > now).sort((a, b) => +a.startAt - +b.startAt)[0];
  return { code: "available", label: "Tersedia", next };
}

export type DriverState = { code: "inactive" | "leave" | "on_duty" | "off_shift" | "available"; label: string; booking?: BookingLite; until?: string };

export function driverStateNow(
  d: typeof s.drivers.$inferSelect,
  bookings: Awaited<ReturnType<typeof loadActiveBookings>>,
  leaves: (typeof s.driverLeaves.$inferSelect)[],
  now = new Date()
): DriverState {
  if (!d.active) return { code: "inactive", label: "Nonaktif" };
  const today = jktDate(now);
  const lv = leaves.find((l) => l.driverId === d.id && l.startDate <= today && l.endDate >= today);
  if (lv) return { code: "leave", label: lv.reason === "Sakit" ? "Sakit" : "Cuti", until: lv.endDate };
  const duty = bookings.find((b) => b.driverId === d.id && (b.status === "in_use" || (b.startAt <= now && b.endAt > now)));
  if (!duty && !worksOn(d, now)) return { code: "off_shift", label: "Libur" };
  if (duty) return { code: "on_duty", label: "Bertugas", booking: duty };
  const [a, b] = SHIFT_HOURS[d.shift] || [6, 20];
  const h = jktHour(now);
  if (h < a || h >= b) return { code: "off_shift", label: "Di luar shift" };
  return { code: "available", label: "Tersedia" };
}

/** Availability for a slot: returns lists of vehicle & driver ids that are free */
export async function availabilityForSlot(start: Date, end: Date, settings: AppSettings, excludeBookingId?: number | number[]) {
  const db = await getDb();
  const [vehicles, drivers, busy, leaves] = await Promise.all([
    db.select().from(s.vehicles).where(eq(s.vehicles.active, true)),
    db.select().from(s.drivers).where(eq(s.drivers.active, true)),
    loadActiveBookings(start, end),
    db.select().from(s.driverLeaves).where(and(lte(s.driverLeaves.startDate, jktDate(end)), gte(s.driverLeaves.endDate, jktDate(start)))),
  ]);
  const maint = await loadMaintenance(jktDate(start), jktDate(end));
  const excl = new Set(Array.isArray(excludeBookingId) ? excludeBookingId : excludeBookingId ? [excludeBookingId] : []);
  const busyList = busy.filter((b) => !excl.has(b.id));
  const busyV = new Set(busyList.map((b) => b.vehicleId));
  const busyD = new Set(busyList.map((b) => b.driverId));
  const maintV = new Set(maint.map((m) => m.vehicleId));
  const today = jktDate();
  const freeVehicles = vehicles.filter((v) => {
    if (busyV.has(v.id) || maintV.has(v.id)) return false;
    if (settings.blockExpiredDocs && hasBlockingDocs(docFlags(v, settings.docReminderDays, today))) return false;
    return true;
  });
  const onLeave = new Set(leaves.map((l) => l.driverId));
  const sh = jktHour(start), eh = jktHour(end) + (end.getMinutes() > 0 ? 1 : 0);
  const sameDay = jktDate(start) === jktDate(end);
  const freeDrivers = drivers
    .filter((d) => !busyD.has(d.id) && !onLeave.has(d.id) && worksOn(d, start) && worksOn(d, end))
    .map((d) => {
      const [a, b] = SHIFT_HOURS[d.shift] || [6, 20];
      return { ...d, inShift: sameDay ? sh >= a && eh <= b : d.shift === "penuh" };
    });
  return { freeVehicles, freeDrivers, totalVehicles: vehicles.length, totalDrivers: drivers.length, blockedByDocs: vehicles.filter((v) => !busyV.has(v.id) && !maintV.has(v.id)).length - freeVehicles.length };
}

export async function fleetSnapshot(now = new Date()) {
  const db = await getDb();
  const today = jktDate(now);
  const [vehicles, drivers, leaves, bookings, maint] = await Promise.all([
    db.select().from(s.vehicles).orderBy(s.vehicles.id),
    db.select().from(s.drivers).orderBy(s.drivers.name),
    db.select().from(s.driverLeaves).where(and(lte(s.driverLeaves.startDate, addDays(today, 14)), gte(s.driverLeaves.endDate, today))),
    loadActiveBookings(now, new Date(now.getTime() + 14 * 86400000)),
    loadMaintenance(today, addDays(today, 14)),
  ]);
  const vStates = vehicles.map((v) => ({ v, st: vehicleStateNow(v, bookings, maint, now) }));
  const dStates = drivers.map((d) => ({ d, st: driverStateNow(d, bookings, leaves, now) }));
  return { vehicles, drivers, leaves, bookings, maint, vStates, dStates };
}

export async function notify(userIds: number[], title: string, body: string, link: string) {
  const ids = [...new Set(userIds)].filter(Boolean);
  if (!ids.length) return;
  const db = await getDb();
  await db.insert(s.notifications).values(ids.map((userId) => ({ userId, title, body, link })));
}

export async function approverFor(divisionId: number, level: number) {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(s.approvalMatrix)
    .where(and(eq(s.approvalMatrix.divisionId, divisionId), eq(s.approvalMatrix.level, level)));
  return row?.approverId ?? null;
}

export async function adminGaIds() {
  const db = await getDb();
  const rows = await db.select({ id: s.users.id, roles: s.users.roles }).from(s.users).where(eq(s.users.active, true));
  return rows.filter((r) => r.roles.includes("admin_ga")).map((r) => r.id);
}

/** user's latest finished booking that has no rating yet */
export async function unratedBooking(userId: number) {
  const db = await getDb();
  const [b] = await db
    .select({ id: s.bookings.id, code: s.bookings.code })
    .from(s.bookings)
    .where(and(eq(s.bookings.requesterId, userId), eq(s.bookings.status, "returned"), sql`${s.bookings.ratingGa} is null`))
    .limit(1);
  return b || null;
}

export function bookingDisplayStatus(b: { status: string; endAt: Date }, now = new Date()) {
  if (b.status === "in_use" && b.endAt < now) return "overdue";
  return b.status;
}

/** Lazily create at most one reminder per kind per user per day (no cron needed). */
export async function dailyReminders(user: { id: number; roles: string[] }, settings: AppSettings) {
  const db = await getDb();
  const since = new Date(Date.now() - 20 * 3600_000);
  const recent = await db
    .select({ title: s.notifications.title })
    .from(s.notifications)
    .where(and(eq(s.notifications.userId, user.id), gte(s.notifications.createdAt, since)));
  const has = (t: string) => recent.some((r) => r.title.startsWith(t));
  const out: (typeof s.notifications.$inferInsert)[] = [];
  const staleBefore = new Date(Date.now() - settings.staleApprovalDays * 86400000);
  if (!has("Pengingat: approval tertunda")) {
    const [{ c }] = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(s.bookings)
      .innerJoin(s.approvalMatrix, and(eq(s.approvalMatrix.divisionId, s.bookings.divisionId), eq(s.approvalMatrix.level, s.bookings.currentLevel)))
      .where(and(eq(s.bookings.status, "pending"), eq(s.approvalMatrix.approverId, user.id), lt(s.bookings.updatedAt, staleBefore)));
    if (c > 0) out.push({ userId: user.id, title: "Pengingat: approval tertunda", body: `${c} pengajuan menunggu keputusan Anda lebih dari ${settings.staleApprovalDays} hari`, link: "/approval" });
  }
  if (user.roles.includes("admin_ga")) {
    if (!has("Pengingat: kendaraan terlambat kembali")) {
      const [{ c }] = await db.select({ c: sql<number>`count(*)::int` }).from(s.bookings).where(and(eq(s.bookings.status, "in_use"), lt(s.bookings.endAt, new Date())));
      if (c > 0) out.push({ userId: user.id, title: "Pengingat: kendaraan terlambat kembali", body: `${c} kendaraan melewati jadwal kembali`, link: "/serah-terima" });
    }
    if (!has("Pengingat: dokumen kendaraan")) {
      const vs = await db.select().from(s.vehicles).where(eq(s.vehicles.active, true));
      const flags = vs.map((v) => docFlags(v, settings.docReminderDays).filter((f) => f.state !== "ok"));
      const expired = flags.filter((f) => f.some((x) => x.state === "expired")).length;
      const soon = flags.filter((f) => f.length && !f.some((x) => x.state === "expired")).length;
      if (expired + soon > 0) out.push({ userId: user.id, title: "Pengingat: dokumen kendaraan", body: `${expired} kendaraan lewat jatuh tempo, ${soon} segera jatuh tempo (pajak/KIR/servis)`, link: "/perawatan" });
    }
  }
  if (out.length) await db.insert(s.notifications).values(out);
}

/** Who may do check-out/check-in: Admin GA, the assigned driver, or the requester when self-driving */
export function canHandleHandover(
  user: { id: number; roles: string[]; driverId: number | null },
  b: { requesterId: number; driverId: number | null; driveMode: string }
) {
  return user.roles.includes("admin_ga") || (!!user.driverId && user.driverId === b.driverId) || (b.requesterId === user.id && b.driveMode === "self_drive");
}

/** Bookings still waiting for approval after their departure time can no longer be approved: auto-reject as expired. */
export const expireBackdated = cache(expireBackdatedRaw);
async function expireBackdatedRaw() {
  const db = await getDb();
  const rows = await db
    .update(s.bookings)
    .set({ status: "rejected", cancelReason: "Expired: melewati tanggal & jam keberangkatan sebelum disetujui", updatedAt: new Date() })
    .where(and(inArray(s.bookings.status, ["pending", "revise", "approved"]), lt(s.bookings.startAt, new Date())))
    .returning({ id: s.bookings.id, code: s.bookings.code, requesterId: s.bookings.requesterId, destination: s.bookings.destination });
  if (rows.length)
    await db.insert(s.notifications).values(
      rows.map((r) => ({ userId: r.requesterId, title: "Booking Rejected (expired)", body: `${r.code} · ${r.destination} · lewat jadwal sebelum disetujui`, link: `/booking/${r.id}` }))
    );
  return rows.length;
}

export const worksOn = (d: { workDays?: string | null }, date: Date) => (d.workDays ?? "1,2,3,4,5,6").split(",").includes(String(new Date(date.getTime() + 7 * 3600_000).getUTCDay()));

/** Costs within what was approved with the trip (fuel voucher + toll/parking allowance) need no further approval. */
export async function costWithinBudget(b: { id: number; tripLeadId: number | null }, c: { fuel: number; toll: number; parking: number; other: number }) {
  const db = await getDb();
  const leadId = b.tripLeadId ?? b.id;
  const [lead] = await db.select({ voucherId: s.bookings.voucherId, allowance: s.bookings.costAllowance }).from(s.bookings).where(eq(s.bookings.id, leadId));
  const [v] = lead?.voucherId ? await db.select({ amount: s.vouchers.amount }).from(s.vouchers).where(eq(s.vouchers.id, lead.voucherId)) : [];
  const fuelBudget = v?.amount ?? 0, allowance = lead?.allowance ?? 0;
  const ok = c.fuel <= fuelBudget && c.toll + c.parking + c.other <= allowance;
  return { ok, fuelBudget, allowance };
}
