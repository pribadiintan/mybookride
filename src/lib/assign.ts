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

type CarpoolBase = { id: number; destination: string; startAt: Date; endAt: Date; passengers: number; driveMode: string; travelType: string };

/** Two trips may share a vehicle when the destination and drive mode match, they leave within the window,
 *  and (unless both are one-way) they also come back within the window. */
export function canShare(a: CarpoolBase, b: CarpoolBase, windowMin: number) {
  const w = windowMin * 60000;
  if (a.driveMode !== b.driveMode || !sameDestination(a.destination, b.destination)) return false;
  if (Math.abs(a.startAt.getTime() - b.startAt.getTime()) > w) return false;
  const bothOneWay = a.travelType === "one_way" && b.travelType === "one_way";
  return bothOneWay || Math.abs(a.endAt.getTime() - b.endAt.getTime()) <= w;
}

/** Carpool options for `b`: other bookings still waiting for GA approval (can be approved together),
 *  and trips already assigned that still have free seats (b can join them). */
export async function carpoolCandidates(b: CarpoolBase, windowMin: number, excludeRequesterId?: number) {
  const db = await getDb();
  const from = new Date(b.startAt.getTime() - windowMin * 60000), to = new Date(b.startAt.getTime() + windowMin * 60000);
  const rows = await db
    .select({ id: s.bookings.id, code: s.bookings.code, status: s.bookings.status, destination: s.bookings.destination, startAt: s.bookings.startAt, endAt: s.bookings.endAt, passengers: s.bookings.passengers, driveMode: s.bookings.driveMode, travelType: s.bookings.travelType, vehicleId: s.bookings.vehicleId, driverId: s.bookings.driverId, tripLeadId: s.bookings.tripLeadId, requesterId: s.bookings.requesterId, requester: s.users.name, seats: s.vehicles.seats, plate: s.vehicles.plate })
    .from(s.bookings)
    .innerJoin(s.users, eq(s.users.id, s.bookings.requesterId))
    .leftJoin(s.vehicles, eq(s.vehicles.id, s.bookings.vehicleId))
    .where(and(inArray(s.bookings.status, ["approved", "assigned"]), gte(s.bookings.startAt, from), lte(s.bookings.startAt, to)));
  const now = Date.now();
  const ok = rows.filter((r) => r.id !== b.id && r.startAt.getTime() > now && canShare(b, r, windowMin));
  const pending = ok.filter((r) => r.status === "approved" && r.requesterId !== excludeRequesterId);
  // assigned: one entry per trip (group), with seats left
  const assigned = ok.filter((r) => r.status === "assigned" && r.vehicleId);
  const trips = new Map<number, { leadId: number; plate: string; vehicleId: number; driverId: number | null; seats: number; pax: number; codes: string[]; startAt: Date; endAt: Date }>();
  if (assigned.length) {
    const leadIds = [...new Set(assigned.map((r) => r.tripLeadId ?? r.id))];
    const members = await db
      .select({ id: s.bookings.id, code: s.bookings.code, passengers: s.bookings.passengers, tripLeadId: s.bookings.tripLeadId, startAt: s.bookings.startAt, endAt: s.bookings.endAt })
      .from(s.bookings)
      .where(and(inArray(s.bookings.status, ["assigned"]), sql`coalesce(${s.bookings.tripLeadId}, ${s.bookings.id}) in (${sql.join(leadIds.map((x) => sql`${x}`), sql`, `)})`));
    for (const r of assigned) {
      const lead = r.tripLeadId ?? r.id;
      if (trips.has(lead)) continue;
      const ms = members.filter((m) => (m.tripLeadId ?? m.id) === lead);
      // b must fit the time window of every member of that trip
      if (!ms.every((m) => canShare(b, { ...r, ...m }, windowMin))) continue;
      const pax = ms.reduce((a, m) => a + m.passengers, 0);
      if ((r.seats ?? 0) - pax < b.passengers) continue;
      trips.set(lead, { leadId: lead, plate: r.plate!, vehicleId: r.vehicleId!, driverId: r.driverId, seats: r.seats ?? 0, pax, codes: ms.map((m) => m.code), startAt: new Date(Math.min(...ms.map((m) => +m.startAt))), endAt: new Date(Math.max(...ms.map((m) => +m.endAt))) });
    }
  }
  return { pending, trips: [...trips.values()] };
}

/** All bookings in the same carpool trip as `b` (including b). */
export async function tripMembers(b: { id: number; tripLeadId: number | null }) {
  const db = await getDb();
  if (!b.tripLeadId) return db.select().from(s.bookings).where(eq(s.bookings.id, b.id));
  return db.select().from(s.bookings).where(eq(s.bookings.tripLeadId, b.tripLeadId)).orderBy(s.bookings.startAt);
}
