"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb, schema as s, resetInstalledCache } from "@/db";
import { requireRole } from "@/lib/auth";
import { getSettings, saveSettings } from "@/lib/settings";
import { seed } from "@/db/seed";

export async function updateSettings(fd: FormData) {
  await requireRole("super_admin");
  const cur = await getSettings();
  const n = (k: string, min: number, max: number) => Math.min(max, Math.max(min, Number(fd.get(k) ?? 0)));
  await saveSettings({
    ...cur,
    companyName: String(fd.get("companyName") || cur.companyName),
    approvalLevels: n("approvalLevels", 1, 3),
    operatingStart: String(fd.get("operatingStart") || cur.operatingStart),
    operatingEnd: String(fd.get("operatingEnd") || cur.operatingEnd),
    maxPassengers: n("maxPassengers", 1, 20),
    minLeadHours: n("minLeadHours", 0, 72),
    requireRating: fd.get("requireRating") === "on",
    blockExpiredDocs: fd.get("blockExpiredDocs") === "on",
    staleApprovalDays: n("staleApprovalDays", 1, 30),
    docReminderDays: n("docReminderDays", 1, 120),
    serviceReminderKm: n("serviceReminderKm", 100, 5000),
    fuelPricePerLiter: n("fuelPricePerLiter", 1000, 50000),
    costPerKmBenchmark: n("costPerKmBenchmark", 100, 20000),
    lowUtilizationPct: n("lowUtilizationPct", 1, 90),
  });
  revalidatePath("/", "layout");
  redirect("/setelan?ok=1");
}

export async function updateMatrix(fd: FormData) {
  await requireRole("super_admin");
  const db = await getDb();
  const rows: (typeof s.approvalMatrix.$inferInsert)[] = [];
  for (const [k, v] of fd.entries()) {
    const m = /^m_(\d+)_(\d)$/.exec(k);
    if (m && v) rows.push({ divisionId: Number(m[1]), level: Number(m[2]), approverId: Number(v) });
  }
  await db.delete(s.approvalMatrix);
  if (rows.length) await db.insert(s.approvalMatrix).values(rows);
  revalidatePath("/", "layout");
  redirect("/setelan?ok=matrix");
}

export async function resetDemo(fd: FormData) {
  await requireRole("super_admin");
  if (String(fd.get("confirm")) !== "RESET") redirect("/setelan?err=reset");
  const db = await getDb();
  resetInstalledCache();
  await seed(db);
  redirect("/login?siap=1");
}
