"use server";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { notify, adminGaIds, costWithinBudget } from "@/lib/domain";
import { tripMembers } from "@/lib/assign";
import { canHandleHandover } from "@/lib/domain";

export async function handover(fd: FormData) {
  const user = await requireUser();
  const db = await getDb();
  const id = Number(fd.get("bookingId"));
  const type = String(fd.get("type"));
  const token = String(fd.get("token"));
  const odometer = Math.round(Number(fd.get("odometer") || 0));
  const fuelLevel = Math.max(0, Math.min(8, Number(fd.get("fuelLevel") || 0)));
  const condition = String(fd.get("condition") || "Baik");
  const note = String(fd.get("note") || "");
  const photo = String(fd.get("photo") || "") || null;
  const back = (m: string) => redirect(`/scan/${token}?err=${encodeURIComponent(m)}`);
  const [b] = await db.select().from(s.bookings).where(eq(s.bookings.id, id));
  if (!b || !b.vehicleId) back("Booking tidak ditemukan.");
  if (!canHandleHandover(user, b)) back("Anda tidak ditugaskan untuk booking ini.");
  const [v] = await db.select().from(s.vehicles).where(eq(s.vehicles.id, b.vehicleId!));
  if (v.qrToken !== token) back("QR tidak cocok dengan kendaraan booking ini.");
  if (odometer < v.odometer) back(`Odometer tidak boleh lebih kecil dari catatan terakhir (${v.odometer.toLocaleString("id-ID")} km).`);
  if (photo && photo.length > 1_500_000) back("Foto terlalu besar.");
  if (type === "checkout") {
    if (b.status !== "assigned") back("Booking tidak dalam status siap diambil.");
    const using = await db.select().from(s.bookings).where(and(eq(s.bookings.vehicleId, v.id), eq(s.bookings.status, "in_use")));
    const prev = using.find((u) => u.endAt <= b.startAt || u.startAt < new Date(b.startAt.getTime() - 2 * 3600_000));
    if (prev) back(`Kendaraan masih tercatat dipakai untuk ${prev.code}. Lakukan check-in dulu.`);
    // carpool: one check-out covers every booking in the trip
    const group = (await tripMembers(b)).filter((x) => x.status === "assigned");
    for (const x of group) {
      await db.insert(s.handovers).values({ bookingId: x.id, type, odometer, fuelLevel, condition, note, photo: x.id === id ? photo : null, confirmedById: user.id });
      await db.update(s.bookings).set({ status: "in_use", updatedAt: new Date() }).where(eq(s.bookings.id, x.id));
    }
    await db.update(s.vehicles).set({ odometer }).where(eq(s.vehicles.id, v.id));
  } else {
    if (b.status !== "in_use") back("Booking tidak sedang dipakai.");
    const group = (await tripMembers(b)).filter((x) => x.status === "in_use");
    for (const x of group) {
      await db.insert(s.handovers).values({ bookingId: x.id, type: "checkin", odometer, fuelLevel, condition, note, photo: x.id === id ? photo : null, confirmedById: user.id });
      await db.update(s.bookings).set({ status: "returned", updatedAt: new Date() }).where(eq(s.bookings.id, x.id));
    }
    await db.update(s.vehicles).set({ odometer }).where(eq(s.vehicles.id, v.id));
    // trip costs are reported by whoever returns the vehicle (driver, or the requester when self-driving)
    const n = (k: string) => Math.max(0, Math.round(Number(String(fd.get(k) || "0").replace(/[^\d.]/g, "")) || 0));
    const fuelLiters = Math.max(0, Number(fd.get("fuelLiters") || 0));
    // one cost report per trip, stored on the lead booking
    if (n("fuel") + n("toll") + n("parking") + n("other") > 0) {
      const c = { fuel: n("fuel"), toll: n("toll"), parking: n("parking"), other: n("other") };
      const budget = await costWithinBudget(b, c);
      await db.insert(s.tripCosts).values({
        bookingId: b.tripLeadId ?? id, ...c, fuelLiters, note: String(fd.get("costNote") || ""), submittedById: user.id,
        ...(budget.ok ? { status: "approved", reviewedAt: new Date(), reviewNote: "Otomatis: dalam voucher & plafon yang disetujui" } : {}),
      });
      if (!budget.ok) await notify(await adminGaIds(), "Biaya perjalanan melebihi plafon · perlu verifikasi", `${b.code} · ${v.plate}`, `/biaya`);
    }
    await notify(group.map((x) => x.requesterId), "Perjalanan selesai · beri penilaian (opsional)", `${b.code} · ${v.plate}`, `/booking/${id}#rating`);
  }
  revalidatePath("/", "layout");
  if (user.roles.includes("admin_ga")) redirect(`/serah-terima?ok=${type}&code=${b.code}`);
  if (user.driverId && user.driverId === b.driverId) redirect(`/tugas?ok=${type}&code=${b.code}`);
  redirect(`/booking/${id}?ok=${type}`);
}
