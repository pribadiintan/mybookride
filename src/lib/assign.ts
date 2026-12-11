import "server-only";
import { and, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { getDb, schema as s } from "@/db";

export async function availableVouchers(date: string) {
  const db = await getDb();
  return db
    .select()
    .from(s.vouchers)
    .where(and(isNull(s.vouchers.bookingId), lte(s.vouchers.validFrom, date), gte(s.vouchers.validTo, date)))
    .orderBy(s.vouchers.validTo)
    .limit(30);
}

export async function recentLoad(vehicleIds: number[], driverIds: number[]) {
  const db = await getDb();
  const since = new Date(Date.now() - 30 * 86400000);
  const rows = await db
    .select({ vehicleId: s.bookings.vehicleId, driverId: s.bookings.driverId, h: sql<number>`extract(epoch from (${s.bookings.endAt} - ${s.bookings.startAt}))/3600` })
    .from(s.bookings)
    .where(and(inArray(s.bookings.status, ["assigned", "in_use", "returned"]), gte(s.bookings.startAt, since)));
  const vh = new Map<number, number>(), dh = new Map<number, number>();
  rows.forEach((r) => {
    if (r.vehicleId && vehicleIds.includes(r.vehicleId)) vh.set(r.vehicleId, (vh.get(r.vehicleId) || 0) + Number(r.h));
    if (r.driverId && driverIds.includes(r.driverId)) dh.set(r.driverId, (dh.get(r.driverId) || 0) + Number(r.h));
  });
  return { vh, dh };
}

const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export function sameDestination(a: string, b: string) {
  const x = norm(a), y = norm(b);
  if (x === y) return true;
  const xa = x.split(" ").slice(0, 2).join(" "), ya = y.split(" ").slice(0, 2).join(" ");
  return xa.length > 4 && xa === ya;
}

/** Bookings that could share a vehicle with `b` (recommendation only). */
export async function carpoolCandidates(b: { id: number; destination: string; startAt: Date; endAt: Date; passengers: number }) {
  const db = await getDb();
  const from = new Date(b.startAt.getTime() - 90 * 60000), to = new Date(b.startAt.getTime() + 90 * 60000);
  const rows = await db
    .select({ id: s.bookings.id, code: s.bookings.code, status: s.bookings.status, destination: s.bookings.destination, startAt: s.bookings.startAt, endAt: s.bookings.endAt, passengers: s.bookings.passengers, vehicleId: s.bookings.vehicleId, driverId: s.bookings.driverId, requester: s.users.name, seats: s.vehicles.seats, plate: s.vehicles.plate })
    .from(s.bookings)
    .innerJoin(s.users, eq(s.users.id, s.bookings.requesterId))
    .leftJoin(s.vehicles, eq(s.vehicles.id, s.bookings.vehicleId))
    .where(and(inArray(s.bookings.status, ["approved", "assigned"]), gte(s.bookings.startAt, from), lte(s.bookings.startAt, to)));
  return rows.filter((r) => r.id !== b.id && sameDestination(r.destination, b.destination));
}
