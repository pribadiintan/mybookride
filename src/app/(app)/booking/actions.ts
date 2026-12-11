"use server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb, schema as s } from "@/db";
import { requireUser, hasRole } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { availabilityForSlot, approverFor, notify, adminGaIds, unratedBooking, expireBackdated, costWithinBudget } from "@/lib/domain";
import { fromJkt, jktDate, fmtDateTime, toLocalInput } from "@/lib/format";

function parseLocal(v: FormDataEntryValue | null): Date | null {
  const str = String(v || "");
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(str)) return null;
  return fromJkt(str.slice(0, 10), str.slice(11, 16));
}

export async function checkAvailability(startStr: string, endStr: string, pax: number, excludeId?: number) {
  await requireUser();
  const start = parseLocal(startStr), end = parseLocal(endStr);
  if (!start || !end || end <= start) return null;
  const settings = await getSettings();
  const a = await availabilityForSlot(start, end, settings, excludeId);
  const fit = a.freeVehicles.filter((v) => v.seats >= pax);
  const byType: Record<string, number> = {};
  fit.forEach((v) => (byType[v.type] = (byType[v.type] || 0) + 1));
  return {
    vehicles: fit.length,
    drivers: a.freeDrivers.length,
    driversInShift: a.freeDrivers.filter((d) => d.inShift).length,
    totalVehicles: a.totalVehicles,
    totalDrivers: a.totalDrivers,
    blockedByDocs: a.blockedByDocs,
    byType,
  };
}

/** first approval level (from `from`) whose approver is not the requester */
async function nextLevel(divisionId: number, requesterId: number, from: number, levels: number) {
  for (let l = from; l <= levels; l++) {
    const ap = await approverFor(divisionId, l);
    if (ap && ap !== requesterId) return { level: l, approverId: ap };
  }
  return null;
}

export async function saveBooking(_: unknown, fd: FormData) {
  const user = await requireUser();
  const settings = await getSettings();
  const db = await getDb();
  const id = Number(fd.get("id") || 0);
  const start = parseLocal(fd.get("startAt"));
  const end = parseLocal(fd.get("endAt"));
  const passengers = Number(fd.get("passengers") || 1);
  const driveMode = String(fd.get("driveMode") || "with_driver");
  const travelType = fd.get("travelType") === "one_way" ? "one_way" : "round_trip";
  const destination = String(fd.get("destination") || "").trim();
  const purpose = String(fd.get("purpose") || "").trim();
  const estimateKm = Number(fd.get("estimateKm") || 0);
  const errors: string[] = [];
  if (!start || !end) errors.push("Tanggal dan jam berangkat/kembali wajib diisi.");
  if (start && end && end <= start) errors.push("Waktu kembali harus setelah waktu berangkat.");
  if (start && start.getTime() < Date.now() + settings.minLeadHours * 3600_000 && !id)
    errors.push(`Booking paling lambat ${settings.minLeadHours} jam sebelum berangkat.`);
  if (start) {
    const hm = toLocalInput(start).slice(11);
    if (hm < settings.operatingStart || hm > settings.operatingEnd) errors.push(`Jam berangkat di luar jam operasional (${settings.operatingStart}–${settings.operatingEnd}).`);
  }
  if (passengers < 1 || passengers > settings.maxPassengers) errors.push(`Jumlah penumpang 1–${settings.maxPassengers} orang.`);
  if (driveMode === "self_drive" && !user.selfDriveAllowed) errors.push("Akun Anda belum diizinkan menyetir sendiri. Pilih 'Dengan driver'.");
  if (destination.length < 3) errors.push("Tujuan wajib diisi.");
  if (purpose.length < 5) errors.push("Keperluan wajib diisi (minimal 5 karakter).");
  if (!id && settings.requireRating) {
    const ur = await unratedBooking(user.id);
    if (ur) errors.push(`Beri penilaian dulu untuk perjalanan ${ur.code} sebelum membuat booking baru.`);
  }
  if (errors.length) return { errors };

  // a TL/Leader's own booking goes straight to Admin GA
  const lvl = user.roles.includes("leader") ? null : await nextLevel(user.divisionId!, user.id, 1, 1);
  const status = lvl ? "pending" : "approved";
  const values = {
    passengers, driveMode, travelType, destination, purpose, estimateKm,
    startAt: start!, endAt: end!, status, currentLevel: lvl?.level ?? settings.approvalLevels, updatedAt: new Date(),
  };
  let bookingId = id;
  if (id) {
    const [b] = await db.select().from(s.bookings).where(eq(s.bookings.id, id));
    if (!b || b.requesterId !== user.id || b.status !== "revise") return { errors: ["Booking ini tidak bisa diubah."] };
    await db.update(s.bookings).set(values).where(eq(s.bookings.id, id));
  } else {
    const [{ c }] = await db.select({ c: sql<number>`count(*)::int` }).from(s.bookings);
    const code = `BR-${jktDate().replace(/-/g, "").slice(2)}-${String(c + 1).padStart(4, "0")}`;
    const [row] = await db
      .insert(s.bookings)
      .values({ ...values, code, requesterId: user.id, divisionId: user.divisionId! })
      .returning({ id: s.bookings.id });
    bookingId = row.id;
  }
  if (lvl) await notify([lvl.approverId], "Pengajuan booking menunggu approval Anda", `${user.name} · ${destination} · ${fmtDateTime(start!)}`, `/booking/${bookingId}`);
  else await notify(await adminGaIds(), "Booking menunggu approval Admin GA", `${destination} · ${fmtDateTime(start!)}`, `/penugasan/${bookingId}`);
  revalidatePath("/", "layout");
  redirect(`/booking/${bookingId}?ok=${id ? "revisi" : "baru"}`);
}

export async function cancelBooking(fd: FormData) {
  const user = await requireUser();
  const db = await getDb();
  const id = Number(fd.get("id"));
  const reason = String(fd.get("reason") || "Dibatalkan pemohon");
  const [b] = await db.select().from(s.bookings).where(eq(s.bookings.id, id));
  if (!b) return;
  if (!hasRole(user, "admin_ga")) return;
  if (!["pending", "revise", "approved", "assigned"].includes(b.status)) return;
  await db.update(s.bookings).set({ status: "cancelled", cancelReason: reason, tripLeadId: null, updatedAt: new Date() }).where(eq(s.bookings.id, id));
  // carpool: the rest of the trip keeps going; hand the trip (voucher, allowance) to the next member if the lead left
  const rest = b.tripLeadId ? (await db.select().from(s.bookings).where(eq(s.bookings.tripLeadId, b.tripLeadId))).filter((x) => x.id !== id && x.status === "assigned") : [];
  if (rest.length) {
    const newLead = b.tripLeadId === id ? rest[0].id : b.tripLeadId!;
    if (b.tripLeadId === id) {
      await db.update(s.bookings).set({ voucherId: b.voucherId, costAllowance: b.costAllowance }).where(eq(s.bookings.id, newLead));
      if (b.voucherId) await db.update(s.vouchers).set({ bookingId: newLead }).where(eq(s.vouchers.id, b.voucherId));
      await db.update(s.bookings).set({ voucherId: null, costAllowance: 0 }).where(eq(s.bookings.id, id));
    }
    await db.update(s.bookings).set({ tripLeadId: rest.length > 1 ? newLead : null }).where(inArray(s.bookings.id, rest.map((x) => x.id)));
  } else if (b.voucherId) await db.update(s.vouchers).set({ bookingId: null, usedAt: null }).where(eq(s.vouchers.id, b.voucherId));
  const driverUser = b.driverId ? await db.select({ id: s.users.id }).from(s.users).where(eq(s.users.driverId, b.driverId)) : [];
  await notify([b.requesterId, ...driverUser.map((d) => d.id)], "Booking dibatalkan Admin GA", `${b.code} · ${b.destination} · ${reason}`, `/booking/${id}`);
  revalidatePath("/", "layout");
}

export async function decide(fd: FormData) {
  const user = await requireUser();
  const settings = await getSettings();
  const db = await getDb();
  const id = Number(fd.get("id"));
  const decision = String(fd.get("decision"));
  const note = String(fd.get("note") || "").trim();
  const back = String(fd.get("back") || `/booking/${id}`);
  const [b] = await db.select().from(s.bookings).where(eq(s.bookings.id, id));
  if (!b || b.status !== "pending") redirect(back);
  if (b.startAt < new Date()) {
    await expireBackdated();
    redirect(back);
  }
  const ap = await approverFor(b.divisionId, b.currentLevel);
  if (ap !== user.id) redirect(back);
  if (decision !== "approved" && note.length < 3) redirect(`${back}${back.includes("?") ? "&" : "?"}err=catatan`);
  await db.insert(s.approvals).values({ bookingId: id, level: b.currentLevel, approverId: user.id, decision: decision === "approved" ? "approved" : "rejected", note });
  const where = `${b.code} · ${b.destination}`;
  if (decision === "approved") {
    const nl = await nextLevel(b.divisionId, b.requesterId, b.currentLevel + 1, 1);
    if (nl) {
      await db.update(s.bookings).set({ currentLevel: nl.level, updatedAt: new Date() }).where(eq(s.bookings.id, id));
      await notify([nl.approverId], `Pengajuan menunggu approval lapis ${nl.level}`, where, `/booking/${id}`);
      await notify([b.requesterId], `Disetujui lapis ${b.currentLevel}, lanjut ke lapis ${nl.level}`, where, `/booking/${id}`);
    } else {
      await db.update(s.bookings).set({ status: "approved", updatedAt: new Date() }).where(eq(s.bookings.id, id));
      await notify([b.requesterId], "Disetujui TL · Waiting for Approval GA", where, `/booking/${id}`);
      await notify(await adminGaIds(), "Booking menunggu approval Admin GA", where, `/penugasan/${id}`);
    }
  } else {
    await db.update(s.bookings).set({ status: "rejected", updatedAt: new Date() }).where(eq(s.bookings.id, id));
    await notify([b.requesterId], "Booking Rejected oleh TL", `${where} · ${note}`, `/booking/${id}`);
  }
  revalidatePath("/", "layout");
  redirect(back);
}

export async function submitCost(_: unknown, fd: FormData) {
  const user = await requireUser();
  const db = await getDb();
  const id = Number(fd.get("id"));
  const [b] = await db.select().from(s.bookings).where(eq(s.bookings.id, id));
  if (!b || b.status !== "returned" || (b.requesterId !== user.id && !hasRole(user, "admin_ga"))) return { error: "Tidak bisa melaporkan biaya untuk booking ini." };
  const n = (k: string) => Math.max(0, Math.round(Number(String(fd.get(k) || "0").replace(/[^\d.]/g, "")) || 0));
  const fuelLiters = Math.max(0, Number(fd.get("fuelLiters") || 0));
  const existing = await db.select().from(s.tripCosts).where(eq(s.tripCosts.bookingId, b.tripLeadId ?? id));
  if (existing.some((c) => c.status !== "rejected")) return { error: "Laporan biaya sudah dikirim." };
  const c = { fuel: n("fuel"), toll: n("toll"), parking: n("parking"), other: n("other") };
  const budget = await costWithinBudget(b, c);
  await db.insert(s.tripCosts).values({
    bookingId: b.tripLeadId ?? id, ...c, fuelLiters, note: String(fd.get("note") || ""), submittedById: user.id,
    ...(budget.ok ? { status: "approved", reviewedAt: new Date(), reviewNote: "Otomatis: dalam voucher & plafon yang disetujui" } : {}),
  });
  if (!budget.ok) await notify(await adminGaIds(), "Biaya perjalanan melebihi plafon · perlu verifikasi", `${b.code} · ${b.destination}`, `/biaya`);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function rateBooking(fd: FormData) {
  const user = await requireUser();
  const db = await getDb();
  const id = Number(fd.get("id"));
  const [b] = await db.select().from(s.bookings).where(and(eq(s.bookings.id, id), eq(s.bookings.requesterId, user.id)));
  if (!b || b.status !== "returned") return;
  const rd = Number(fd.get("ratingDriver") || 0) || null;
  const rg = Number(fd.get("ratingGa") || 0) || 5;
  await db.update(s.bookings).set({ ratingDriver: b.driverId ? rd : null, ratingGa: rg, ratingNote: String(fd.get("ratingNote") || "") }).where(eq(s.bookings.id, id));
  revalidatePath("/", "layout");
  redirect(`/booking/${id}?ok=rating`);
}

export async function requestCancel(fd: FormData) {
  const user = await requireUser();
  const db = await getDb();
  const id = Number(fd.get("id"));
  const note = String(fd.get("note") || "").trim();
  const [b] = await db.select().from(s.bookings).where(eq(s.bookings.id, id));
  if (!b || b.requesterId !== user.id || !["pending", "revise", "approved", "assigned"].includes(b.status)) redirect(`/booking/${id}`);
  await db.update(s.bookings).set({ cancelRequestedAt: new Date(), cancelRequestNote: note }).where(eq(s.bookings.id, id));
  await notify(await adminGaIds(), "Permintaan pembatalan booking", `${b.code} · ${user.name}${note ? ` · ${note}` : ""}`, `/booking/${id}`);
  revalidatePath("/", "layout");
  redirect(`/booking/${id}?ok=minta-batal`);
}
