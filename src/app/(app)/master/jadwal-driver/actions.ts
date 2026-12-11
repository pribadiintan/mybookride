"use server";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb, schema as s } from "@/db";
import { requireRole } from "@/lib/auth";

const back = (d: number, w: string, q: string) => redirect(`/master/jadwal-driver?d=${d}${w ? `&minggu=${w}` : ""}&${q}`);

export async function saveSchedule(fd: FormData) {
  await requireRole("admin_ga");
  const db = await getDb();
  const id = Number(fd.get("driverId"));
  const days = fd.getAll("day").map(String).filter((x) => /^[0-6]$/.test(x)).sort();
  if (!days.length) back(id, String(fd.get("minggu") || ""), "err=days");
  await db.update(s.drivers).set({ shift: String(fd.get("shift") || "pagi"), workDays: days.join(",") }).where(eq(s.drivers.id, id));
  revalidatePath("/", "layout");
  back(id, String(fd.get("minggu") || ""), "ok=jadwal");
}

export async function addLeave(fd: FormData) {
  await requireRole("admin_ga");
  const db = await getDb();
  const driverId = Number(fd.get("driverId"));
  const startDate = String(fd.get("startDate") || ""), endDate = String(fd.get("endDate") || "") || startDate;
  if (!startDate || endDate < startDate) back(driverId, String(fd.get("minggu") || ""), "err=leave");
  await db.insert(s.driverLeaves).values({ driverId, startDate, endDate, reason: String(fd.get("reason") || "Cuti") });
  revalidatePath("/", "layout");
  back(driverId, String(fd.get("minggu") || ""), "ok=cuti");
}

export async function deleteLeave(fd: FormData) {
  await requireRole("admin_ga");
  const db = await getDb();
  await db.delete(s.driverLeaves).where(eq(s.driverLeaves.id, Number(fd.get("id"))));
  revalidatePath("/", "layout");
  back(Number(fd.get("driverId")), String(fd.get("minggu") || ""), "ok=hapus");
}
