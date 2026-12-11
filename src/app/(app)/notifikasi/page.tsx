import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { PageHeader, btn, Empty } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Notifikasi" };

async function markAll() {
  "use server";
  const user = await requireUser();
  const db = await getDb();
  await db.update(s.notifications).set({ read: true }).where(and(eq(s.notifications.userId, user.id), eq(s.notifications.read, false)));
  revalidatePath("/", "layout");
}

export default async function Notifications() {
  const user = await requireUser();
  const db = await getDb();
  const rows = await db.select().from(s.notifications).where(eq(s.notifications.userId, user.id)).orderBy(desc(s.notifications.createdAt)).limit(100);
  return (
    <>
      <PageHeader title="Notifikasi" subtitle="Notifikasi hanya muncul di dalam aplikasi." actions={<form action={markAll}><button className={btn.secondary}>Tandai semua dibaca</button></form>} />
      {rows.length === 0 ? (
        <Empty>Belum ada notifikasi.</Empty>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {rows.map((n) => (
            <li key={n.id} className={n.read ? "" : "bg-brand-50/50"}>
              <Link href={n.link} className="flex items-start gap-3 px-4 py-3 hover:bg-slate-50">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-slate-200" : "bg-brand-600"}`} />
                <span>
                  <span className="block text-sm font-medium text-slate-800">{n.title}</span>
                  <span className="block text-xs text-slate-500">{n.body} · {fmtDateTime(n.createdAt)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
