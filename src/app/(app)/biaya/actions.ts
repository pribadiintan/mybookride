"use server";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema as s } from "@/db";
import { requireRole } from "@/lib/auth";
import { notify } from "@/lib/domain";
import { rupiah } from "@/lib/format";

export async function reviewCost(fd: FormData) {
  const user = await requireRole("admin_ga");
  const db = await getDb();
  const id = Number(fd.get("id"));
  const decision = String(fd.get("decision"));
  const note = String(fd.get("note") || "");
  const [c] = await db.select().from(s.tripCosts).where(eq(s.tripCosts.id, id));
  if (!c || c.status !== "pending") return;
  if (decision === "rejected" && note.length < 3) return;
  await db.update(s.tripCosts).set({ status: decision === "approved" ? "approved" : "rejected", reviewedById: user.id, reviewedAt: new Date(), reviewNote: note }).where(eq(s.tripCosts.id, id));
  const [b] = await db.select().from(s.bookings).where(eq(s.bookings.id, c.bookingId));
  await notify([c.submittedById], decision === "approved" ? "Laporan biaya disetujui" : "Laporan biaya ditolak, mohon kirim ulang", `${b.code} · ${rupiah(c.fuel + c.toll + c.parking + c.other)}${note ? ` · ${note}` : ""}`, `/booking/${b.id}`);
  revalidatePath("/", "layout");
}
