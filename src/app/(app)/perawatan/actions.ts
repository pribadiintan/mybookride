"use server";
import { and, eq, inArray, lt, gt, lte } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb, schema as s } from "@/db";
import { requireRole } from "@/lib/auth";
import { addDays, jktDate, fromJkt } from "@/lib/format";
import { notify, adminGaIds } from "@/lib/domain";

export async function scheduleMaintenance(fd: FormData) {
  await requireRole("admin_ga");
  const db = await getDb();
  const vehicleId = Number(fd.get("vehicleId"));
  const startDate = String(fd.get("startDate"));
  const endDate = String(fd.get("endDate") || startDate);
  if (!vehicleId || !startDate || endDate < startDate) redirect("/perawatan/baru?err=1");
  await db.insert(s.maintenance).values({
    vehicleId, type: String(fd.get("type")), startDate, endDate, cost: Math.max(0, Number(fd.get("cost") || 0)),
    vendor: String(fd.get("vendor") || ""), note: String(fd.get("note") || ""), status: ["scheduled", "in_progress", "done"].includes(String(fd.get("status"))) ? String(fd.get("status")) : startDate <= jktDate() ? "in_progress" : "scheduled",
  });
  const clash = await db
    .select({ id: s.bookings.id, code: s.bookings.code })
    .from(s.bookings)
    .where(and(eq(s.bookings.vehicleId, vehicleId), inArray(s.bookings.status, ["assigned"]), lt(s.bookings.startAt, fromJkt(endDate, "23:59")), gt(s.bookings.endAt, fromJkt(startDate, "00:00"))));
  if (clash.length) await notify(await adminGaIds(), "Jadwal perawatan bentrok dengan booking", `${clash.map((c) => c.code).join(", ")} perlu dipindah ke kendaraan lain`, `/perawatan`);
  revalidatePath("/", "layout");
  redirect(`/perawatan?ok=1${clash.length ? `&clash=${clash.map((c) => c.code).join(",")}` : ""}`);
}

export async function updateMaintenance(fd: FormData) {
  await requireRole("admin_ga");
  const db = await getDb();
  const id = Number(fd.get("id"));
  const status = String(fd.get("status"));
  const [m] = await db.select().from(s.maintenance).where(eq(s.maintenance.id, id));
  if (!m) return;
  const today = jktDate();
  const cost = fd.get("cost") != null ? Math.max(0, Number(fd.get("cost") || m.cost)) : m.cost;
  await db.update(s.maintenance).set({ status, cost, endDate: status === "done" && m.endDate > today ? today : m.endDate }).where(eq(s.maintenance.id, id));
  if (status === "done" && m.incidentId) {
    await db.update(s.incidents).set({ status: "resolved", repairCost: cost, resolvedNote: `Diperbaiki ${m.vendor || "di bengkel"}` }).where(eq(s.incidents.id, m.incidentId));
  }
  if (status === "done") {
    const [v] = await db.select().from(s.vehicles).where(eq(s.vehicles.id, m.vehicleId));
    const patch: Partial<typeof s.vehicles.$inferInsert> = {};
    if (m.type === "servis") { patch.serviceDueDate = addDays(today, 180); patch.serviceDueKm = Math.ceil((v.odometer + 10000) / 1000) * 1000; }
    if (m.type === "pajak") patch.taxDue = addDays(v.taxDue && v.taxDue > today ? v.taxDue : today, 365);
    if (m.type === "kir") patch.kirDue = addDays(today, 182);
    if (Object.keys(patch).length) await db.update(s.vehicles).set(patch).where(eq(s.vehicles.id, v.id));
  }
  revalidatePath("/", "layout");
}

/** "Terjadwal" becomes "Di bengkel" automatically once the start date arrives. */
export async function promoteStarted() {
  const db = await getDb();
  await db.update(s.maintenance).set({ status: "in_progress" }).where(and(eq(s.maintenance.status, "scheduled"), lte(s.maintenance.startDate, jktDate())));
}
