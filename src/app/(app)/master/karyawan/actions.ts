"use server";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb, schema as s } from "@/db";
import { requireRole, canSeePrivate } from "@/lib/auth";

const ROLES = ["pemohon", "leader", "admin_ga", "driver"];

export async function saveUser(fd: FormData) {
  const me = await requireRole("admin_ga");
  const db = await getDb();
  const id = Number(fd.get("id") || 0);
  const email = String(fd.get("email") || "").trim().toLowerCase();
  const name = String(fd.get("name") || "").trim();
  if (!email || !name) redirect(`/master/karyawan/${id || "baru"}?err=wajib`);
  const roles = me.roles.includes("admin_ga") ? ROLES.filter((r) => fd.get(`role_${r}`) === "on") : undefined;
  const v: Partial<typeof s.users.$inferInsert> = {
    name, email, empNo: String(fd.get("empNo") || ""), position: String(fd.get("position") || "Staf"),
    divisionId: Number(fd.get("divisionId")) || null, selfDriveAllowed: fd.get("selfDriveAllowed") === "on", active: fd.get("active") === "on",
  };
  if (canSeePrivate(me)) { v.phone = String(fd.get("phone") || ""); v.licenseNo = String(fd.get("licenseNo") || ""); }
  if (roles) v.roles = roles.length ? roles : ["pemohon"];
  if (roles) v.driverId = roles.includes("driver") ? Number(fd.get("driverId")) || null : null;
  const pw = String(fd.get("password") || "");
  if (pw) v.passwordHash = await bcrypt.hash(pw, 8);
  try {
    if (id) await db.update(s.users).set(v).where(eq(s.users.id, id));
    else {
      if (!pw) redirect(`/master/karyawan/baru?err=password`);
      const [r] = await db.insert(s.users).values({ ...(v as typeof s.users.$inferInsert), roles: v.roles || ["pemohon"] }).returning({ id: s.users.id });
      revalidatePath("/", "layout");
      redirect(`/master/karyawan/${r.id}?ok=1`);
    }
  } catch (e) {
    if ((e as Error).message?.includes("NEXT_REDIRECT")) throw e;
    redirect(`/master/karyawan/${id || "baru"}?err=email`);
  }
  revalidatePath("/", "layout");
  redirect(`/master/karyawan/${id}?ok=1`);
}

export async function importUsers(_: unknown, fd: FormData) {
  await requireRole("admin_ga");
  const db = await getDb();
  const file = fd.get("file") as File | null;
  const text = file && file.size ? await file.text() : String(fd.get("text") || "");
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return { error: "File kosong atau hanya berisi judul kolom." };
  const sep = lines[0].includes(";") ? ";" : ",";
  const head = lines[0].split(sep).map((h) => h.trim().toLowerCase());
  const need = ["nik", "nama", "email", "kode_divisi"];
  const miss = need.filter((n) => !head.includes(n));
  if (miss.length) return { error: `Kolom wajib tidak ada: ${miss.join(", ")}` };
  const divs = await db.select().from(s.divisions);
  const existing = new Set((await db.select({ e: s.users.email }).from(s.users)).map((x) => x.e));
  const hash = await bcrypt.hash(String(fd.get("password") || "mybookride123"), 8);
  const rows: (typeof s.users.$inferInsert)[] = [];
  const errors: string[] = [];
  lines.slice(1).forEach((l, i) => {
    const c = l.split(sep).map((x) => x.trim());
    const g = (k: string) => c[head.indexOf(k)] ?? "";
    const email = g("email").toLowerCase();
    const div = divs.find((d) => d.code.toLowerCase() === g("kode_divisi").toLowerCase());
    if (!email || !g("nama")) return errors.push(`Baris ${i + 2}: nama/email kosong`);
    if (!div) return errors.push(`Baris ${i + 2}: kode divisi '${g("kode_divisi")}' tidak dikenal`);
    if (existing.has(email)) return errors.push(`Baris ${i + 2}: ${email} sudah terdaftar`);
    existing.add(email);
    const roles = (g("peran") || "pemohon").split("|").map((r) => r.trim()).filter((r) => ROLES.includes(r));
    rows.push({ empNo: g("nik"), name: g("nama"), email, phone: g("telepon"), divisionId: div.id, position: g("jabatan") || "Staf", licenseNo: g("sim"), selfDriveAllowed: ["ya", "y", "1", "true"].includes(g("boleh_setir_sendiri").toLowerCase()), roles: roles.includes("pemohon") ? roles : ["pemohon", ...roles], passwordHash: hash });
  });
  for (let i = 0; i < rows.length; i += 200) await db.insert(s.users).values(rows.slice(i, i + 200));
  revalidatePath("/", "layout");
  return { ok: `${rows.length} karyawan diimpor.`, errors };
}
