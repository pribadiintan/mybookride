import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { eq } from "drizzle-orm";
import { getDb, schema, isInstalled } from "@/db";

const COOKIE = "mbr_session";
const secret = () =>
  new TextEncoder().encode(process.env.AUTH_SECRET || "mybookride-dev-secret-change-me-in-production-please");

export type SessionUser = typeof schema.users.$inferSelect;

export async function createSession(userId: number) {
  const token = await new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

export async function getUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const db = await getDb();
    if (!(await isInstalled(db))) return null;
    const [u] = await db.select().from(schema.users).where(eq(schema.users.id, Number(payload.uid)));
    return u && u.active ? u : null;
  } catch {
    return null;
  }
}

export async function requireUser(): Promise<SessionUser> {
  const u = await getUser();
  if (!u) redirect("/login");
  return u;
}

export const hasRole = (u: Pick<SessionUser, "roles">, ...roles: string[]) =>
  roles.some((r) => u.roles.includes(r));

export async function requireRole(...roles: string[]): Promise<SessionUser> {
  const u = await requireUser();
  if (!hasRole(u, ...roles)) redirect("/?akses=ditolak");
  return u;
}

/** Full personal data is only visible to Admin GA */
export const canSeePrivate = (u: Pick<SessionUser, "roles">) => u.roles.includes("admin_ga");
