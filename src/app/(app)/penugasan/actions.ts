"use server";
import { and, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb, schema as s } from "@/db";
import { requireRole } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { availabilityForSlot, notify, expireBackdated } from "@/lib/domain";
import { canShare } from "@/lib/assign";
import { fmtDateTime, jktDate } from "@/lib/format";

/** One GA approval covers the trip: vehicle, driver, fuel voucher and toll/parking allowance.
 *  Several bookings can be approved together onto one vehicle (carpool), or a booking can join a trip already assigned. */
export async function assignBooking(fd: FormData) {
  const user = await requireRole("admin_ga");
  const db = await getDb();
  const settings = await getSettings();
  const id = Number(fd.get("id"));
  const joinIds = [...new Set(fd.getAll("join").map(Number).filter((x) => x && x !== id))];
  const joinTrip = Number(fd.get("joinTrip") || 0) || null;
  const voucherId = Number(fd.get("voucherId") || 0) || null;
  const allowance = Math.max(0, Math.round(Number(String(fd.get("allowance") || "0").replace(/[^\d]/g, "")) || 0));
  const note = String(fd.get("note") || "");
  const fail = (m: string): never => redirect(`/penugasan/${id}?err=${encodeURIComponent(m)}`);
  const [b] = await db.select().from(s.bookings).where(eq(s.bookings.id, id));
  if (!b || b.status !== "approved") fail("Booking ini tidak lagi menunggu approval Admin GA.");
  const fresh = joinIds.length ? [b, ...(await db.select().from(s.bookings).where(inArray(s.bookings.id, joinIds)))] : [b];
  if (fresh.length !== joinIds.length + 1) fail("Sebagian booking yang dipilih tidak ditemukan.");
  for (const x of fresh) {
    if (x.status !== "approved") fail(`${x.code} tidak lagi menunggu approval Admin GA.`);
    if (x.requesterId === user.id) fail(`${x.code} adalah booking Anda sendiri. Approval harus dilakukan Admin GA lain.`);
    if (x.startAt < new Date()) {
      await expireBackdated();
      fail(`Jadwal berangkat ${x.code} sudah lewat. Booking otomatis Rejected (expired).`);
    }
  }
  // existing trip to join (already assigned)
  const tripMembersNow = joinTrip ? await db.select().from(s.bookings).where(and(eq(s.bookings.status, "assigned"), sql`coalesce(${s.bookings.tripLeadId}, ${s.bookings.id}) = ${joinTrip}`)) : [];
  if (joinTrip && !tripMembersNow.length) fail("Trip yang mau digabung sudah tidak tersedia.");
  const everyone = [...tripMembersNow, ...fresh];
  for (let i = 0; i < everyone.length; i++)
    for (let j = i + 1; j < everyone.length; j++)
      if (!canShare(everyone[i], everyone[j], settings.carpoolWindowMin))
        fail(`${everyone[i].code} dan ${everyone[j].code} tidak bisa digabung: tujuan, cara berangkat, atau jam berangkat/pulang berbeda lebih dari ${settings.carpoolWindowMin} menit.`);

  const lead = tripMembersNow[0] ? (tripMembersNow[0].tripLeadId ?? tripMembersNow[0].id) : b.id;
  const vehicleId = joinTrip ? tripMembersNow[0].vehicleId! : Number(fd.get("vehicleId") || 0);
  const driverId = joinTrip ? tripMembersNow[0].driverId : Number(fd.get("driverId") || 0) || null;
  if (!vehicleId) fail("Pilih kendaraan.");
  if (b.driveMode === "with_driver" && !driverId) fail("Pilih driver.");
  const start = new Date(Math.min(...everyone.map((x) => +x.startAt))), end = new Date(Math.max(...everyone.map((x) => +x.endAt)));
  const a = await availabilityForSlot(start, end, settings, tripMembersNow.map((x) => x.id));
  if (!a.freeVehicles.some((v) => v.id === vehicleId)) fail("Kendaraan sudah terpakai, sedang perawatan, atau dokumennya kedaluwarsa di jam tersebut.");
  if (driverId && !a.freeDrivers.some((d) => d.id === driverId && d.inShift)) fail("Driver tidak tersedia di jam tersebut (cuti, libur, di luar shift, atau sedang bertugas).");
  const [veh] = await db.select().from(s.vehicles).where(eq(s.vehicles.id, vehicleId));
  const pax = everyone.reduce((x, y) => x + y.passengers, 0);
  if (pax > veh.seats) fail(`Total penumpang ${pax} orang melebihi ${veh.seats} kursi ${veh.plate}. Kurangi booking yang digabung atau pilih kendaraan lebih besar.`);
  if (voucherId && !joinTrip) {
    const [v] = await db.select().from(s.vouchers).where(and(eq(s.vouchers.id, voucherId), isNull(s.vouchers.bookingId)));
    if (!v || v.validTo < jktDate(b.startAt)) fail("Voucher tidak valid atau sudah dipakai.");
    await db.update(s.vouchers).set({ bookingId: lead, usedAt: new Date() }).where(eq(s.vouchers.id, voucherId));
  }
  const grouped = everyone.length > 1;
  const codes = everyone.map((x) => x.code).join(", ");
  const now = new Date();
  for (const x of fresh) {
    const isLead = x.id === lead;
    await db
      .update(s.bookings)
      .set({
        status: "assigned", vehicleId, driverId: x.driveMode === "with_driver" ? driverId : null,
        voucherId: isLead && !joinTrip ? voucherId : null, costAllowance: isLead && !joinTrip ? allowance : 0,
        tripLeadId: grouped ? lead : null, assignedById: user.id, assignedAt: now,
        assignNote: grouped ? `Perjalanan gabungan: ${codes}. ${note}`.trim() : note, updatedAt: now,
      })
      .where(eq(s.bookings.id, x.id));
    await db.insert(s.approvals).values({ bookingId: x.id, level: 2, approverId: user.id, decision: "approved", note: note || (grouped ? `Digabung: ${codes}` : "") });
    await notify([x.requesterId], "Booking Approved · kendaraan & driver sudah ditugaskan", `${x.code} · ${veh.plate} · ${fmtDateTime(x.startAt)}${grouped ? " · perjalanan gabungan" : ""}`, `/booking/${x.id}`);
  }
  if (grouped) await db.update(s.bookings).set({ tripLeadId: lead, assignNote: `Perjalanan gabungan: ${codes}.` }).where(inArray(s.bookings.id, tripMembersNow.map((x) => x.id)));
  if (driverId) {
    const du = await db.select({ id: s.users.id }).from(s.users).where(eq(s.users.driverId, driverId));
    await notify(du.map((x) => x.id), grouped ? "Tugas perjalanan gabungan" : "Tugas baru", `${codes} · ${veh.plate} · ${b.destination} · ${fmtDateTime(start)}`, `/booking/${lead}`);
  }
  revalidatePath("/", "layout");
  redirect(`/penugasan?ok=${encodeURIComponent(fresh.map((x) => x.code).join(", ") + (grouped ? ` disetujui sebagai perjalanan gabungan (${veh.plate})` : " disetujui dan ditugaskan"))}`);
}

export async function gaDecline(fd: FormData) {
  const user = await requireRole("admin_ga");
  const db = await getDb();
  const id = Number(fd.get("id"));
  const note = String(fd.get("note") || "").trim();
  if (note.length < 3) redirect(`/penugasan/${id}?err=${encodeURIComponent("Alasan wajib diisi saat menolak.")}`);
  const [b] = await db.select().from(s.bookings).where(eq(s.bookings.id, id));
  if (!b || b.status !== "approved") redirect("/penugasan");
  await db.insert(s.approvals).values({ bookingId: id, level: 2, approverId: user.id, decision: "rejected", note });
  await db
    .update(s.bookings)
    .set({ status: "rejected", currentLevel: 2, updatedAt: new Date() })
    .where(eq(s.bookings.id, id));
  await notify([b.requesterId], "Booking Rejected oleh Admin GA", `${b.code} · ${note}`, `/booking/${id}`);
  revalidatePath("/", "layout");
  redirect(`/penugasan?ok=${encodeURIComponent(b.code + " ditolak")}`);
}
