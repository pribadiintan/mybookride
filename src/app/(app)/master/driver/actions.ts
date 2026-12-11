"use server";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb, schema as s } from "@/db";
import { requireRole } from "@/lib/auth";

export async function saveDriver(fd: FormData) {
  await requireRole("admin_ga");
  const db = await getDb();
  const id = Number(fd.get("id") || 0);
  const v = {
    empNo: String(fd.get("empNo") || ""), name: String(fd.get("name") || "").trim(), phone: String(fd.get("phone") || ""),
    licenseNo: String(fd.get("licenseNo") || ""), licenseType: String(fd.get("licenseType") || "A"), licenseExpiry: String(fd.get("licenseExpiry") || "") || null,
    shift: String(fd.get("shift") || "pagi"), pool: String(fd.get("pool") || ""), active: fd.get("active") === "on",
  };
  if (!v.name || !v.phone) redirect(`/master/driver/${id || "baru"}?err=1`);
  let rid = id;
  if (id) await db.update(s.drivers).set(v).where(eq(s.drivers.id, id));
  else [{ id: rid }] = await db.insert(s.drivers).values(v).returning({ id: s.drivers.id });
  revalidatePath("/", "layout");
  redirect(`/master/driver/${rid}?ok=1`);
}

export async function addLeave(fd: FormData) {
  await requireRole("admin_ga");
  const db = await getDb();
  const driverId = Number(fd.get("driverId"));
  const startDate = String(fd.get("startDate")), endDate = String(fd.get("endDate") || startDate);
  if (startDate && endDate >= startDate) await db.insert(s.driverLeaves).values({ driverId, startDate, endDate, reason: String(fd.get("reason") || "Cuti") });
  revalidatePath("/", "layout");
  redirect(`/master/driver/${driverId}?ok=1`);
}

export async function deleteLeave(fd: FormData) {
  await requireRole("admin_ga");
  const db = await getDb();
  await db.delete(s.driverLeaves).where(eq(s.driverLeaves.id, Number(fd.get("id"))));
  revalidatePath("/", "layout");
}
