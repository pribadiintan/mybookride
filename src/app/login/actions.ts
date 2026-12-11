"use server";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb, schema as s, migrate, isInstalled, resetInstalledCache } from "@/db";
import { createSession, destroySession } from "@/lib/auth";
import { seed } from "@/db/seed";

export async function login(_: unknown, fd: FormData) {
  const email = String(fd.get("email") || "").trim().toLowerCase();
  const password = String(fd.get("password") || "");
  const db = await getDb();
  if (!(await isInstalled(db))) return { error: "Database belum disiapkan." };
  const [u] = await db.select().from(s.users).where(eq(s.users.email, email));
  if (!u || !u.active || !(await bcrypt.compare(password, u.passwordHash))) return { error: "Email atau password salah." };
  await createSession(u.id);
  redirect("/");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

export async function setupDatabase() {
  const db = await getDb();
  if (await isInstalled(db)) redirect("/login");
  await migrate(db);
  resetInstalledCache();
  await seed(db);
  redirect("/login?siap=1");
}
