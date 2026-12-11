"use server";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb, schema as s } from "@/db";
import { requireUser, requireRole } from "@/lib/auth";
import { adminGaIds, notify } from "@/lib/domain";
import { fromJkt } from "@/lib/format";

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

export async function resolveIncident(fd: FormData) {
  await requireRole("admin_ga");
  const db = await getDb();
  const id = Number(fd.get("id"));
  await db
    .update(s.incidents)
    .set({ status: "resolved", repairCost: Math.max(0, Number(fd.get("repairCost") || 0)), resolvedNote: String(fd.get("resolvedNote") || "") })
    .where(eq(s.incidents.id, id));
  revalidatePath("/", "layout");
}
