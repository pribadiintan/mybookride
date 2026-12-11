import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { getSettings } from "@/lib/settings";
import { PageHeader, Table, td, Badge, btn, input, Alert } from "@/components/ui";
import { fmtDateTime, TRAVEL_LABEL, DRIVE_LABEL } from "@/lib/format";
import { decide } from "../booking/actions";

export const metadata = { title: "Approval" };

export default async function ApprovalPage({ searchParams }: { searchParams: Promise<{ tab?: string; err?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const db = await getDb();
  const settings = await getSettings();
  const tab = sp.tab === "riwayat" ? "riwayat" : "antrean";
  const now = Date.now();
  const queue = await db
    .select({ b: s.bookings, name: s.users.name, position: s.users.position, div: s.divisions.name })
    .from(s.bookings)
    .innerJoin(s.approvalMatrix, and(eq(s.approvalMatrix.divisionId, s.bookings.divisionId), eq(s.approvalMatrix.level, s.bookings.currentLevel)))
    .innerJoin(s.users, eq(s.users.id, s.bookings.requesterId))
    .innerJoin(s.divisions, eq(s.divisions.id, s.bookings.divisionId))
    .where(and(eq(s.bookings.status, "pending"), eq(s.approvalMatrix.approverId, user.id)))
    .orderBy(s.bookings.updatedAt);
  const history =
    tab === "riwayat"
      ? await db
          .select({ a: s.approvals, code: s.bookings.code, id: s.bookings.id, dest: s.bookings.destination, name: s.users.name })
          .from(s.approvals)
          .innerJoin(s.bookings, eq(s.bookings.id, s.approvals.bookingId))
          .innerJoin(s.users, eq(s.users.id, s.bookings.requesterId))
          .where(eq(s.approvals.approverId, user.id))
          .orderBy(desc(s.approvals.decidedAt))
          .limit(100)
      : [];
  const stale = queue.filter((q) => (now - q.b.updatedAt.getTime()) / 86400000 >= settings.staleApprovalDays);
  return (
    <>
      <PageHeader title="Approval Leader" subtitle="Setujui pengajuan tim Anda. Setelah itu booking diteruskan ke Admin GA untuk approval dan penugasan kendaraan." />
      <div className="mb-4 flex gap-1 border-b border-slate-200">
        {[["antrean", `Menunggu keputusan (${queue.length})`], ["riwayat", "Riwayat keputusan saya"]].map(([k, l]) => (
          <Link key={k} href={`/approval?tab=${k}`} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === k ? "border-brand-700 text-brand-800" : "border-transparent text-slate-500"}`}>{l}</Link>
        ))}
      </div>
      {sp.err === "catatan" && <div className="mb-3"><Alert tone="red">Catatan wajib diisi saat menolak atau meminta revisi.</Alert></div>}
      {tab === "antrean" && stale.length > 0 && (
        <div className="mb-3"><Alert>{stale.length} pengajuan sudah menunggu lebih dari {settings.staleApprovalDays} hari. Mohon diputuskan agar pemohon bisa merencanakan perjalanan.</Alert></div>
      )}
      {tab === "antrean" ? (
        queue.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">Tidak ada pengajuan yang menunggu Anda.</div>
        ) : (
          <div className="space-y-3">
            {queue.map(({ b, name, position, div }) => {
              const days = Math.floor((now - b.updatedAt.getTime()) / 86400000);
              return (
                <div key={b.id} className={`rounded-xl border bg-white p-4 shadow-sm ${days >= settings.staleApprovalDays ? "border-amber-300" : "border-slate-200"}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <Link href={`/booking/${b.id}`} className="font-semibold text-brand-800 hover:underline">{b.code} · {b.destination}</Link>
                      <div className="text-sm text-slate-600">{name} · {position} · {div}</div>
                      <div className="mt-1 text-sm text-slate-700">{b.purpose}</div>
                      <div className="mt-1 text-xs text-slate-500">
                        {fmtDateTime(b.startAt)} s/d {fmtDateTime(b.endAt)} · {TRAVEL_LABEL[b.travelType]} · {b.passengers} orang · {DRIVE_LABEL[b.driveMode]}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Badge tone="amber">Approval Leader</Badge>
                      <span className={`text-xs ${days >= settings.staleApprovalDays ? "font-medium text-amber-700" : "text-slate-500"}`}>Menunggu {days} hari</span>
                    </div>
                  </div>
                  <form action={decide} className="mt-3 flex flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={b.id} />
                    <input type="hidden" name="back" value="/approval" />
                    <input name="note" placeholder="Catatan (wajib untuk tolak/revisi)" className={`${input} max-w-sm! flex-1`} />
                    <button name="decision" value="approved" className={btn.primary}>Setujui</button>
                    <button name="decision" value="revise" className={btn.warn}>Revisi</button>
                    <button name="decision" value="rejected" className={btn.danger}>Tolak</button>
                  </form>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <Table head={["Waktu", "Booking", "Pemohon", "Sebagai", "Keputusan", "Catatan"]} empty={!history.length}>
          {history.map(({ a, code, id, dest, name }) => (
            <tr key={a.id}>
              <td className={`${td} text-xs`}>{fmtDateTime(a.decidedAt)}</td>
              <td className={td}><Link href={`/booking/${id}`} className="text-brand-700 hover:underline">{code}</Link><div className="text-xs text-slate-500">{dest}</div></td>
              <td className={td}>{name}</td>
              <td className={td}>{a.level === 1 ? "Leader" : "Admin GA"}</td>
              <td className={td}><Badge tone={a.decision === "approved" ? "emerald" : a.decision === "rejected" ? "red" : "orange"}>{a.decision === "approved" ? "Disetujui" : a.decision === "rejected" ? "Ditolak" : "Revisi"}</Badge></td>
              <td className={`${td} text-xs`}>{a.note || "-"}</td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
