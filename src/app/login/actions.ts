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
  // simple lock so two clicks/tabs don't seed at the same time
  const lock = await db
    .insert(s.meta)
    .values({ key: "seeding", value: new Date().toISOString() })
    .onConflictDoNothing()
    .returning();
  if (!lock.length) {
    const [row] = await db.select().from(s.meta).where(eq(s.meta.key, "seeding"));
    if (row && Date.now() - new Date(row.value).getTime() < 5 * 60_000) redirect("/login?proses=1");
    await db.update(s.meta).set({ value: new Date().toISOString() }).where(eq(s.meta.key, "seeding"));
  }
  try {
    resetInstalledCache();
    await seed(db);
  } finally {
    await db.delete(s.meta).where(eq(s.meta.key, "seeding"));
  }
  redirect("/login?siap=1");
}
