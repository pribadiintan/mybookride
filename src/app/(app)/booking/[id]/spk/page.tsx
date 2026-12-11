import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import QRCode from "qrcode";
import { requireUser, hasRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { getSettings } from "@/lib/settings";
import { fmtDateTime, rupiah, TRAVEL_LABEL, fmtDate } from "@/lib/format";
import { PrintButton } from "@/components/print-button";

export const metadata = { title: "SPK" };

export default async function Spk({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const db = await getDb();
  const settings = await getSettings();
  const [row] = await db
    .select({ b: s.bookings, u: s.users, d: s.divisions })
    .from(s.bookings)
    .innerJoin(s.users, eq(s.users.id, s.bookings.requesterId))
    .innerJoin(s.divisions, eq(s.divisions.id, s.bookings.divisionId))
    .where(eq(s.bookings.id, Number(id)));
  if (!row || !row.b.vehicleId) notFound();
  if (!(row.b.requesterId === user.id || hasRole(user, "admin_ga", "leader"))) notFound();
  const { b, u, d } = row;
  const [v] = await db.select().from(s.vehicles).where(eq(s.vehicles.id, b.vehicleId!));
  const [dr] = b.driverId ? await db.select().from(s.drivers).where(eq(s.drivers.id, b.driverId)) : [];
  const leadId = b.tripLeadId ?? b.id;
  const [lead] = await db.select({ voucherId: s.bookings.voucherId, costAllowance: s.bookings.costAllowance }).from(s.bookings).where(eq(s.bookings.id, leadId));
  const [vc] = lead?.voucherId ? await db.select().from(s.vouchers).where(eq(s.vouchers.id, lead.voucherId)) : [];
  const mates = b.tripLeadId
    ? await db.select({ code: s.bookings.code, name: s.users.name, passengers: s.bookings.passengers, status: s.bookings.status }).from(s.bookings).innerJoin(s.users, eq(s.users.id, s.bookings.requesterId)).where(eq(s.bookings.tripLeadId, b.tripLeadId))
    : [];
  const [ga] = b.assignedById ? await db.select().from(s.users).where(eq(s.users.id, b.assignedById)) : [];
  const qr = await QRCode.toDataURL(`SPK ${b.code} ${v.plate}`, { margin: 0, width: 120 });
  const rows: [string, string][] = [
    ["Nomor SPK", `SPK/${b.code}`],
    ["Pemohon", `${u.name} · ${u.position}`],
    ["Divisi / cost center", `${d.name} · ${d.costCenter}`],
    ["Tujuan", b.destination],
    ["Keperluan", b.purpose],
    ["Jenis perjalanan", `${TRAVEL_LABEL[b.travelType]} · ${b.passengers} orang`],
    ["Berangkat", fmtDateTime(b.startAt)],
    ["Kembali (rencana)", fmtDateTime(b.endAt)],
    ["Kendaraan", `${v.plate} · ${v.brand} ${v.model} (${v.color})`],
    ["Driver", dr ? `${dr.name} · ${dr.phone}` : "Setir sendiri"],
    ["Voucher BBM", vc ? `${vc.code} · ${rupiah(vc.amount)} · berlaku s/d ${fmtDate(vc.validTo)}` : "-"],
    ["Plafon tol, parkir & lain", rupiah(lead?.costAllowance ?? 0)],
    ...(mates.length > 1 ? [["Perjalanan gabungan", mates.filter((m) => m.status !== "cancelled").map((m) => `${m.code} (${m.name}, ${m.passengers} org)`).join("; ")] as [string, string]] : []),
  ];
  return (
    <div className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-8 shadow-sm print:border-0 print:shadow-none">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-xs uppercase tracking-wider text-slate-500">{settings.companyName}</div>
          <h1 className="mt-1 text-xl font-semibold">Surat Perintah Kerja — Pemakaian Kendaraan</h1>
        </div>
        <img src={qr} alt="QR SPK" className="h-20 w-20" />
      </div>
      <table className="mt-6 w-full text-sm">
        <tbody>
          {rows.map(([k, val]) => (
            <tr key={k} className="border-b border-slate-100">
              <td className="w-44 py-2 pr-3 text-slate-500">{k}</td>
              <td className="py-2 font-medium text-slate-800">{val}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-10 grid grid-cols-3 gap-6 text-center text-xs text-slate-600">
        {[["Pemohon", u.name], ["Admin GA", ga?.name || ""], ["Driver", dr?.name || "-"]].map(([r, n]) => (
          <div key={r}>
            <div>{r}</div>
            <div className="mt-12 border-t border-slate-300 pt-1 font-medium text-slate-800">{n}</div>
          </div>
        ))}
      </div>
      <p className="mt-8 text-[11px] text-slate-400">Diterbitkan {fmtDateTime(b.assignedAt)} melalui Remala Book Ride. Dokumen demo dengan data fiktif.</p>
      <div className="no-print mt-6"><PrintButton /></div>
    </div>
  );
}
