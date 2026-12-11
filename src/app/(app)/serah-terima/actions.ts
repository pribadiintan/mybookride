"use server";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb, schema as s } from "@/db";
import { requireRole } from "@/lib/auth";
import { notify } from "@/lib/domain";

export async function handover(fd: FormData) {
  const user = await requireRole("admin_ga");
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
  const [v] = await db.select().from(s.vehicles).where(eq(s.vehicles.id, b.vehicleId!));
  if (v.qrToken !== token) back("QR tidak cocok dengan kendaraan booking ini.");
  if (odometer < v.odometer) back(`Odometer tidak boleh lebih kecil dari catatan terakhir (${v.odometer.toLocaleString("id-ID")} km).`);
  if (photo && photo.length > 1_500_000) back("Foto terlalu besar.");
  if (type === "checkout") {
    if (b.status !== "assigned") back("Booking tidak dalam status siap diambil.");
    const using = await db.select().from(s.bookings).where(and(eq(s.bookings.vehicleId, v.id), eq(s.bookings.status, "in_use")));
    const prev = using.find((u) => u.endAt <= b.startAt || u.startAt < new Date(b.startAt.getTime() - 2 * 3600_000));
    if (prev) back(`Kendaraan masih tercatat dipakai untuk ${prev.code}. Lakukan check-in dulu.`);
    await db.insert(s.handovers).values({ bookingId: id, type, odometer, fuelLevel, condition, note, photo, confirmedById: user.id });
    await db.update(s.bookings).set({ status: "in_use", updatedAt: new Date() }).where(eq(s.bookings.id, id));
    await db.update(s.vehicles).set({ odometer }).where(eq(s.vehicles.id, v.id));
    await notify([b.requesterId], "Kendaraan sudah diserahkan", `${b.code} · ${v.plate} · selamat jalan`, `/booking/${id}`);
  } else {
    if (b.status !== "in_use") back("Booking tidak sedang dipakai.");
    await db.insert(s.handovers).values({ bookingId: id, type: "checkin", odometer, fuelLevel, condition, note, photo, confirmedById: user.id });
    await db.update(s.bookings).set({ status: "returned", updatedAt: new Date() }).where(eq(s.bookings.id, id));
    await db.update(s.vehicles).set({ odometer }).where(eq(s.vehicles.id, v.id));
    await notify([b.requesterId], "Perjalanan selesai: kirim laporan biaya & penilaian", `${b.code} · ${v.plate}`, `/booking/${id}`);
  }
  revalidatePath("/", "layout");
  redirect(`/serah-terima?ok=${type}&code=${b.code}`);
}
