"use server";
import bcrypt from "bcryptjs";
import { and, eq, inArray, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb, schema as s } from "@/db";
import { requireRole } from "@/lib/auth";
import { EMP_ROLES, INACTIVE_REASONS } from "@/lib/format";

const ROLES = ["pemohon", "leader", "admin_ga", "driver"];

type Db = Awaited<ReturnType<typeof getDb>>;
const back = (id: number | string, q: string) => redirect(`/master/karyawan/${id}?${q}`);

export async function saveUser(fd: FormData) {
  const me = await requireRole("admin_ga");
  const db = await getDb();
  const id = Number(fd.get("id") || 0);
  const email = String(fd.get("email") || "").trim().toLowerCase();
  const name = String(fd.get("name") || "").trim();
  if (!email || !name) back(id || "baru", "err=wajib");
  const roleKey = String(fd.get("role") || "pemohon");
  const roleDef = EMP_ROLES.find((r) => r.key === roleKey) ?? EMP_ROLES[0];
  if (id === me.id && roleKey !== "admin_ga") back(id, "err=self");
  const v: Partial<typeof s.users.$inferInsert> = {
    name, email, empNo: String(fd.get("empNo") || ""), position: String(fd.get("position") || "Staf"),
    divisionId: Number(fd.get("divisionId")) || null, selfDriveAllowed: fd.get("selfDriveAllowed") === "on",
    phone: String(fd.get("phone") || ""), licenseNo: String(fd.get("licenseNo") || ""), roles: [...roleDef.roles],
  };
  const pw = String(fd.get("password") || "");
  if (pw) v.passwordHash = await bcrypt.hash(pw, 8);
  if (!id && !pw) back("baru", "err=password");
  let uid = id;
  try {
    if (id) await db.update(s.users).set(v).where(eq(s.users.id, id));
    else [{ id: uid }] = await db.insert(s.users).values(v as typeof s.users.$inferInsert).returning({ id: s.users.id });
  } catch (e) {
    if ((e as Error).message?.includes("NEXT_REDIRECT")) throw e;
    back(id || "baru", "err=email");
  }
  const [u] = await db.select().from(s.users).where(eq(s.users.id, uid));
  // Leader (Checker): approver for the chosen divisions
  const approveDivs = roleKey === "leader" ? fd.getAll("approveDiv").map(Number).filter(Boolean) : [];
  await db.delete(s.approvalMatrix).where(and(eq(s.approvalMatrix.level, 1), eq(s.approvalMatrix.approverId, uid)));
  if (approveDivs.length) {
    await db.delete(s.approvalMatrix).where(and(eq(s.approvalMatrix.level, 1), inArray(s.approvalMatrix.divisionId, approveDivs)));
    await db.insert(s.approvalMatrix).values(approveDivs.map((d) => ({ divisionId: d, level: 1, approverId: uid })));
  }
  await syncDriver(db, u, roleKey === "driver" ? fd : null);
  revalidatePath("/", "layout");
  back(uid, "ok=1");
}

/** A driver is an Employee with role Driver: keep the linked drivers row in step. */
async function syncDriver(db: Db, u: typeof s.users.$inferSelect, fd: FormData | null) {
  if (!fd) {
    if (u.driverId) await db.update(s.drivers).set({ active: false }).where(eq(s.drivers.id, u.driverId));
    if (u.driverId) await db.update(s.users).set({ driverId: null }).where(eq(s.users.id, u.id));
    return;
  }
  const v = {
    empNo: u.empNo, name: u.name, phone: u.phone, licenseNo: u.licenseNo,
    licenseType: String(fd.get("licenseType") || "A"), licenseExpiry: String(fd.get("licenseExpiry") || "") || null,
    pool: String(fd.get("pool") || "Pool Jakarta"), active: u.active,
  };
  // shift & work days are managed in Master → Jadwal Driver
  if (u.driverId) await db.update(s.drivers).set(v).where(eq(s.drivers.id, u.driverId));
  else {
    const [d] = await db.insert(s.drivers).values(v).returning({ id: s.drivers.id });
    await db.update(s.users).set({ driverId: d.id }).where(eq(s.users.id, u.id));
  }
}

export async function disableUser(fd: FormData) {
  const me = await requireRole("admin_ga");
  const db = await getDb();
  const id = Number(fd.get("id"));
  const reason = String(fd.get("reason") || "");
  const note = String(fd.get("note") || "").trim();
  if (!INACTIVE_REASONS.includes(reason)) back(id, "err=reason");
  if (reason === "Lainnya" && !note) back(id, "err=reasonNote");
  if (id === me.id) back(id, "err=selfdisable");
  const [u] = await db.update(s.users).set({ active: false, inactiveReason: note ? `${reason}: ${note}` : reason, inactiveAt: new Date() }).where(eq(s.users.id, id)).returning();
  if (u?.driverId) await db.update(s.drivers).set({ active: false }).where(eq(s.drivers.id, u.driverId));
  await db.delete(s.approvalMatrix).where(eq(s.approvalMatrix.approverId, id));
  revalidatePath("/", "layout");
  back(id, "ok=disabled");
}

export async function enableUser(fd: FormData) {
  await requireRole("admin_ga");
  const db = await getDb();
  const id = Number(fd.get("id"));
  const [u] = await db.update(s.users).set({ active: true, inactiveReason: "", inactiveAt: null }).where(eq(s.users.id, id)).returning();
  if (u?.driverId) await db.update(s.drivers).set({ active: true }).where(eq(s.drivers.id, u.driverId));
  revalidatePath("/", "layout");
  back(id, "ok=enabled");
}

export async function deleteUser(fd: FormData) {
  const me = await requireRole("admin_ga");
  const db = await getDb();
  const id = Number(fd.get("id"));
  if (id === me.id) back(id, "err=selfdelete");
  const [u] = await db.select().from(s.users).where(eq(s.users.id, id));
  if (!u) redirect("/master/karyawan");
  const used = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(s.bookings).where(eq(s.bookings.requesterId, id)),
    db.select({ n: sql<number>`count(*)::int` }).from(s.approvals).where(eq(s.approvals.approverId, id)),
    u.driverId ? db.select({ n: sql<number>`count(*)::int` }).from(s.bookings).where(eq(s.bookings.driverId, u.driverId)) : Promise.resolve([{ n: 0 }]),
    db.select({ n: sql<number>`count(*)::int` }).from(s.handovers).where(eq(s.handovers.confirmedById, id)),
  ]);
  if (used.some(([r]) => r.n > 0)) back(id, "err=inuse");
  await db.delete(s.approvalMatrix).where(eq(s.approvalMatrix.approverId, id));
  await db.delete(s.notifications).where(eq(s.notifications.userId, id));
  if (u.driverId) {
    await db.delete(s.driverLeaves).where(eq(s.driverLeaves.driverId, u.driverId));
    await db.delete(s.drivers).where(eq(s.drivers.id, u.driverId));
  }
  await db.delete(s.users).where(eq(s.users.id, id));
  revalidatePath("/", "layout");
  redirect(`/master/karyawan?ok=${encodeURIComponent(`${u.name} dihapus.`)}`);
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
  return { ok: `${rows.length} employee diimpor.`, errors };
}
