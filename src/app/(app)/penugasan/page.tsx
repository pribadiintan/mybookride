import { getSettings } from "@/lib/settings";
import { GaTabs } from "@/components/ga-tabs";
import { expireBackdated } from "@/lib/domain";
import Link from "next/link";
import { eq, inArray, and, isNotNull } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { Table, td, Badge, btn, Alert } from "@/components/ui";
import { fmtDateTime, TRAVEL_LABEL, DRIVE_LABEL } from "@/lib/format";
import { canShare } from "@/lib/assign";

export const metadata = { title: "Approval Admin GA" };

export default async function AssignList({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const sp = await searchParams;
  await requireRole("admin_ga");
  const db = await getDb();
  await expireBackdated();
  const settings = await getSettings();
  const rows = await db
    .select({ b: s.bookings, name: s.users.name, div: s.divisions.code })
    .from(s.bookings)
    .innerJoin(s.users, eq(s.users.id, s.bookings.requesterId))
    .innerJoin(s.divisions, eq(s.divisions.id, s.bookings.divisionId))
    .where(eq(s.bookings.status, "approved"))
    .orderBy(s.bookings.startAt);
  const cancelReq = await db
    .select({ b: s.bookings, name: s.users.name })
    .from(s.bookings)
    .innerJoin(s.users, eq(s.users.id, s.bookings.requesterId))
    .where(and(isNotNull(s.bookings.cancelRequestedAt), inArray(s.bookings.status, ["pending", "revise", "approved", "assigned"])))
    .orderBy(s.bookings.startAt);
  const others = await db
    .select({ id: s.bookings.id, destination: s.bookings.destination, startAt: s.bookings.startAt, endAt: s.bookings.endAt, passengers: s.bookings.passengers, driveMode: s.bookings.driveMode, travelType: s.bookings.travelType })
    .from(s.bookings)
    .where(and(inArray(s.bookings.status, ["approved", "assigned"])));
  const carpoolCount = (b: (typeof rows)[number]["b"]) =>
    others.filter((o) => o.id !== b.id && o.startAt.getTime() > Date.now() && canShare(b, o, settings.carpoolWindowMin)).length;
  return (
    <>
      <GaTabs active="perjalanan" />
      {sp.ok && <div className="mb-4"><Alert tone="emerald">{sp.ok}. Pemohon sudah diberi notifikasi.</Alert></div>}
      {cancelReq.length > 0 && (
        <div className="mb-5 rounded-2xl border border-red-200 bg-red-50/60 p-4">
          <h2 className="mb-2 text-sm font-black text-red-800">Permintaan pembatalan dari pemohon ({cancelReq.length})</h2>
          <ul className="space-y-1.5 text-sm">
            {cancelReq.map(({ b, name }) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2">
                <span><b>{b.code}</b> · {name} · {b.destination} · {fmtDateTime(b.startAt)}{b.cancelRequestNote ? ` · “${b.cancelRequestNote}”` : ""}</span>
                <Link href={`/booking/${b.id}`} className={btn.small}>Tinjau & batalkan</Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Table head={["Berangkat", "Booking", "Pemohon", "Kebutuhan", "Saran", ""]} empty={!rows.length}>
        {rows.map(({ b, name, div }) => {
          const cp = carpoolCount(b);
          const soon = b.startAt.getTime() - Date.now() < 24 * 3600_000;
          return (
            <tr key={b.id}>
              <td className={`${td} text-xs`}>
                {fmtDateTime(b.startAt)}
                {soon && <div className="mt-1"><Badge tone="red">&lt; 24 jam</Badge></div>}
              </td>
              <td className={td}>
                <Link href={`/booking/${b.id}`} className="font-medium text-brand-700 hover:underline">{b.code}</Link>
                <div className="max-w-xs truncate text-xs text-slate-500">{b.destination}</div>
              </td>
              <td className={td}>{name}<div className="text-xs text-slate-500">{div}</div></td>
              <td className={`${td} text-xs`}>{b.passengers} orang · {DRIVE_LABEL[b.driveMode]}<br />{TRAVEL_LABEL[b.travelType]}</td>
              <td className={td}>{cp > 0 ? <Badge tone="sky">Bisa digabung ({cp})</Badge> : <span className="text-xs text-slate-400">-</span>}</td>
              <td className={td}><Link href={`/penugasan/${b.id}`} className={btn.small}>Proses</Link></td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}
