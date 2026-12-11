"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { getSettings, saveSettings } from "@/lib/settings";

export async function updateSettings(fd: FormData) {
  await requireRole("admin_ga");
  const cur = await getSettings();
  const n = (k: string, min: number, max: number) => Math.min(max, Math.max(min, Number(fd.get(k) ?? 0)));
  await saveSettings({
    ...cur,
    companyName: String(fd.get("companyName") || cur.companyName),
    approvalLevels: 1,
    operatingStart: String(fd.get("operatingStart") || cur.operatingStart),
    operatingEnd: String(fd.get("operatingEnd") || cur.operatingEnd),
    maxPassengers: n("maxPassengers", 1, 20),
    minLeadHours: n("minLeadHours", 0, 72),
    requireRating: fd.get("requireRating") === "on",
    blockExpiredDocs: fd.get("blockExpiredDocs") === "on",
    staleApprovalDays: n("staleApprovalDays", 1, 30),
    carpoolWindowMin: n("carpoolWindowMin", 15, 240),
    docReminderDays: n("docReminderDays", 1, 120),
    serviceReminderKm: n("serviceReminderKm", 100, 5000),
    fuelPricePerLiter: n("fuelPricePerLiter", 1000, 50000),
    costPerKmBenchmark: n("costPerKmBenchmark", 100, 20000),
    lowUtilizationPct: n("lowUtilizationPct", 1, 90),
  });
  revalidatePath("/", "layout");
  redirect("/setelan?ok=1");
}
