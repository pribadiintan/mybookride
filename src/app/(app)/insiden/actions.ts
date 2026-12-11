"use server";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb, schema as s } from "@/db";
import { requireUser, requireRole } from "@/lib/auth";
import { adminGaIds, notify } from "@/lib/domain";
import { fromJkt, jktDate } from "@/lib/format";

export async function reportIncident(fd: FormData) {
  const user = await requireUser();
  const db = await getDb();
  const bookingId = Number(fd.get("bookingId") || 0) || null;
  const vehicleId = Number(fd.get("vehicleId"));
  const at = String(fd.get("occurredAt") || "");
  const description = String(fd.get("description") || "").trim();
  if (!vehicleId || description.length < 5 || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at)) redirect(`/insiden/baru?err=1${bookingId ? `&booking=${bookingId}` : ""}`);
  const photo = String(fd.get("photo") || "") || null;
  const [row] = await db
    .insert(s.incidents)
    .values({ vehicleId, bookingId, reportedById: user.id, occurredAt: fromJkt(at.slice(0, 10), at.slice(11)), type: String(fd.get("type")), severity: String(fd.get("severity")), description, photo })
    .returning({ id: s.incidents.id });
  const [v] = await db.select().from(s.vehicles).where(eq(s.vehicles.id, vehicleId));
  await notify(await adminGaIds(), "Laporan insiden baru", `${v.plate} · ${description.slice(0, 60)}`, `/insiden/${row.id}`);
  revalidatePath("/", "layout");
  redirect(`/insiden/${row.id}`);
}

/** Repair work for an incident is a maintenance record, so its cost is counted once (in Perawatan & the dashboard). */
export async function sendToWorkshop(fd: FormData) {
  await requireRole("admin_ga");
  const db = await getDb();
  const id = Number(fd.get("id"));
  const [i] = await db.select().from(s.incidents).where(eq(s.incidents.id, id));
  if (!i) redirect("/insiden");
  const startDate = String(fd.get("startDate") || "");
  const endDate = String(fd.get("endDate") || "") || startDate;
  if (!startDate || endDate < startDate) redirect(`/insiden/${id}?err=1`);
  await db.insert(s.maintenance).values({
    vehicleId: i.vehicleId, type: "perbaikan", startDate, endDate, cost: Math.max(0, Number(fd.get("cost") || 0)),
    vendor: String(fd.get("vendor") || ""), note: `Perbaikan insiden: ${i.description}`, status: startDate <= jktDate() ? "in_progress" : "scheduled", incidentId: id,
  });
  revalidatePath("/", "layout");
  redirect(`/insiden/${id}?ok=bengkel`);
}

/** Close an incident that needs no workshop repair (no cost). */
export async function resolveIncident(fd: FormData) {
  await requireRole("admin_ga");
  const db = await getDb();
  const id = Number(fd.get("id"));
  await db.update(s.incidents).set({ status: "resolved", repairCost: 0, resolvedNote: String(fd.get("resolvedNote") || "Selesai tanpa perbaikan") }).where(eq(s.incidents.id, id));
  revalidatePath("/", "layout");
  redirect(`/insiden/${id}`);
}
