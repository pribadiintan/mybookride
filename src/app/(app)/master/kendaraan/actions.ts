"use server";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb, schema as s } from "@/db";
import { requireRole } from "@/lib/auth";

const str = (fd: FormData, k: string) => String(fd.get(k) || "").trim();
const dateOrNull = (fd: FormData, k: string) => (str(fd, k) ? str(fd, k) : null);

export async function saveVehicle(fd: FormData) {
  await requireRole("admin_ga");
  const db = await getDb();
  const id = Number(fd.get("id") || 0);
  const values = {
    plate: str(fd, "plate").toUpperCase(),
    brand: str(fd, "brand"),
    model: str(fd, "model"),
    type: str(fd, "type"),
    seats: Number(fd.get("seats") || 5),
    color: str(fd, "color"),
    year: Number(fd.get("year") || 2020),
    transmission: str(fd, "transmission") || "M/T",
    chassisNo: str(fd, "chassisNo"),
    engineNo: str(fd, "engineNo"),
    bpkbNo: str(fd, "bpkbNo"),
    pool: str(fd, "pool"),
    odometer: Number(fd.get("odometer") || 0),
    refKmPerLiter: Number(fd.get("refKmPerLiter") || 10),
    monthlyFixedCost: Number(fd.get("monthlyFixedCost") || 0),
    taxDue: dateOrNull(fd, "taxDue"),
    tax5Due: dateOrNull(fd, "tax5Due"),
    kirDue: dateOrNull(fd, "kirDue"),
    serviceDueDate: dateOrNull(fd, "serviceDueDate"),
    serviceDueKm: Number(fd.get("serviceDueKm") || 0) || null,
    active: fd.get("active") === "on",
    notes: str(fd, "notes"),
  };
  if (!values.plate || !values.brand || !values.model) redirect(`/master/kendaraan/${id || "baru"}?err=1`);
  if (id) await db.update(s.vehicles).set(values).where(eq(s.vehicles.id, id));
  else {
    const [r] = await db.insert(s.vehicles).values({ ...values, qrToken: "QR" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 7).toUpperCase() }).returning({ id: s.vehicles.id });
    revalidatePath("/", "layout");
    redirect(`/master/kendaraan/${r.id}?ok=1`);
  }
  revalidatePath("/", "layout");
  redirect(`/master/kendaraan/${id}?ok=1`);
}
