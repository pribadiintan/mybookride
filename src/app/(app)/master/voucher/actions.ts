"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb, schema as s } from "@/db";
import { requireRole } from "@/lib/auth";

export async function generateVouchers(fd: FormData) {
  await requireRole("admin_ga");
  const db = await getDb();
  const count = Math.min(200, Math.max(1, Number(fd.get("count") || 10)));
  const amount = Math.max(10000, Number(fd.get("amount") || 300000));
  const validFrom = String(fd.get("validFrom")), validTo = String(fd.get("validTo"));
  if (!validFrom || validTo < validFrom) redirect("/master/voucher?err=1");
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const code = () => Array.from({ length: 6 }, () => A[Math.floor(Math.random() * A.length)]).join("") + "-" + Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join("");
  await db.insert(s.vouchers).values(Array.from({ length: count }, () => ({ code: code(), amount, validFrom, validTo })));
  revalidatePath("/", "layout");
  redirect(`/master/voucher?ok=${count}`);
}
