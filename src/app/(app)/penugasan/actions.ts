"use server";
import { and, eq, gte, inArray, isNull, lte, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb, schema as s } from "@/db";
import { requireRole } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { availabilityForSlot, notify, expireBackdated } from "@/lib/domain";
import { fmtDateTime, jktDate } from "@/lib/format";

export async function assignBooking(fd: FormData) {
  const user = await requireRole("admin_ga");
  const db = await getDb();
  const settings = await getSettings();
  const id = Number(fd.get("id"));
  const vehicleId = Number(fd.get("vehicleId"));
  const driverId = Number(fd.get("driverId") || 0) || null;
  const voucherId = Number(fd.get("voucherId") || 0) || null;
  const carpoolWith = Number(fd.get("carpoolWith") || 0) || undefined;
  const note = String(fd.get("note") || "");
  const fail = (m: string) => redirect(`/penugasan/${id}?err=${encodeURIComponent(m)}`);
  const [b] = await db.select().from(s.bookings).where(eq(s.bookings.id, id));
  if (!b || b.status !== "approved") fail("Booking ini tidak lagi menunggu approval Admin GA.");
  if (b.requesterId === user.id) fail("Booking ini milik Anda sendiri. Approval harus dilakukan Admin GA lain.");
  if (b.startAt < new Date()) {
    await expireBackdated();
    fail("Jadwal berangkat sudah lewat. Booking otomatis Rejected (expired).");
  }
  if (!vehicleId) fail("Pilih kendaraan.");
  if (b.driveMode === "with_driver" && !driverId) fail("Pilih driver.");
  const a = await availabilityForSlot(b.startAt, b.endAt, settings, carpoolWith);
  let partner: typeof b | undefined;
  if (carpoolWith) [partner] = await db.select().from(s.bookings).where(eq(s.bookings.id, carpoolWith));
  const vehicleOk = a.freeVehicles.some((v) => v.id === vehicleId) || (partner && partner.vehicleId === vehicleId);
  if (!vehicleOk) fail("Kendaraan sudah terpakai, sedang perawatan, atau dokumennya kedaluwarsa di jam tersebut.");
  if (driverId && !(a.freeDrivers.some((d) => d.id === driverId) || (partner && partner.driverId === driverId))) fail("Driver tidak tersedia di jam tersebut.");
  if (voucherId) {
    const [v] = await db.select().from(s.vouchers).where(and(eq(s.vouchers.id, voucherId), isNull(s.vouchers.bookingId)));
    if (!v || v.validTo < jktDate(b.startAt)) fail("Voucher tidak valid atau sudah dipakai.");
    await db.update(s.vouchers).set({ bookingId: id, usedAt: new Date() }).where(eq(s.vouchers.id, voucherId));
  }
  await db
    .update(s.bookings)
    .set({ status: "assigned", vehicleId, driverId: b.driveMode === "with_driver" ? driverId : null, voucherId, assignedById: user.id, assignedAt: new Date(), assignNote: carpoolWith ? `Digabung dengan ${partner?.code}. ${note}`.trim() : note, updatedAt: new Date() })
    .where(eq(s.bookings.id, id));
  await db.insert(s.approvals).values({ bookingId: id, level: 2, approverId: user.id, decision: "approved", note: note || (carpoolWith ? `Digabung dengan ${partner?.code}` : "") });
  const [veh] = await db.select().from(s.vehicles).where(eq(s.vehicles.id, vehicleId));
  if (driverId) {
    const du = await db.select({ id: s.users.id }).from(s.users).where(eq(s.users.driverId, driverId));
    await notify(du.map((x) => x.id), "Tugas baru", `${b.code} · ${veh.plate} · ${b.destination} · ${fmtDateTime(b.startAt)}`, `/booking/${id}`);
  }
  await notify([b.requesterId], "Booking Approved · kendaraan & driver sudah ditugaskan", `${b.code} · ${veh.plate} · ${fmtDateTime(b.startAt)}`, `/booking/${id}`);
  revalidatePath("/", "layout");
  redirect(`/penugasan?ok=${encodeURIComponent(b.code + " disetujui dan ditugaskan")}`);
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
