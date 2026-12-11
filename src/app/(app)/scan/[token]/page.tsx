import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { requireUser, hasRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { getSettings } from "@/lib/settings";
import { docFlags, fleetSnapshot, canHandleHandover } from "@/lib/domain";
import { Card, PageHeader, Badge, btn, input, Alert, Field } from "@/components/ui";
import { fmtDateTime, fmtDate, num, rupiah } from "@/lib/format";
import { handover } from "../../serah-terima/actions";
import { PhotoInput } from "./photo-input";

export const metadata = { title: "Serah terima" };

export default async function Scan({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ err?: string }> }) {
  const { token } = await params;
  const sp = await searchParams;
  const user = await requireUser();
  const db = await getDb();
  const settings = await getSettings();
  const [v] = await db.select().from(s.vehicles).where(eq(s.vehicles.qrToken, token));
  if (!v) notFound();
  const snap = await fleetSnapshot();
  const st = snap.vStates.find((x) => x.v.id === v.id)!.st;
  const isGa = hasRole(user, "admin_ga");
  const all = await db
    .select({ b: s.bookings, name: s.users.name, driver: s.drivers.name, driverPhone: s.drivers.phone })
    .from(s.bookings)
    .innerJoin(s.users, eq(s.users.id, s.bookings.requesterId))
    .leftJoin(s.drivers, eq(s.drivers.id, s.bookings.driverId))
    .where(and(eq(s.bookings.vehicleId, v.id), inArray(s.bookings.status, ["assigned", "in_use"])))
    .orderBy(s.bookings.startAt);
  const allowed = all.filter(({ b }) => canHandleHandover(user, b));
  // carpool: one check-out/check-in covers everyone in the shared trip, so show one card per trip
  const seen = new Set<number>();
  const bookings = allowed.filter(({ b }) => {
    if (!b.tripLeadId) return true;
    if (seen.has(b.tripLeadId)) return false;
    seen.add(b.tripLeadId);
    return true;
  });
  const ridersOf = (b: (typeof all)[number]["b"]) => (b.tripLeadId ? all.filter((x) => x.b.tripLeadId === b.tripLeadId) : []);
  const leadIds = [...new Set(bookings.map(({ b }) => b.tripLeadId ?? b.id))];
  const budgets = leadIds.length
    ? await db.select({ id: s.bookings.id, allowance: s.bookings.costAllowance, voucher: s.vouchers.amount }).from(s.bookings).leftJoin(s.vouchers, eq(s.vouchers.id, s.bookings.voucherId)).where(inArray(s.bookings.id, leadIds))
    : [];
  const budgetOf = (b: { id: number; tripLeadId: number | null }) => budgets.find((x) => x.id === (b.tripLeadId ?? b.id));
  const flags = docFlags(v, settings.docReminderDays).filter((f) => f.state !== "ok");
  const now = new Date();
  return (
    <>
      <PageHeader title={`${v.plate}`} subtitle={`${v.brand} ${v.model} · ${v.color} · ${v.pool}`} actions={<Link href={isGa ? "/serah-terima" : user.driverId ? "/tugas" : "/booking"} className={btn.secondary}>Kembali</Link>} />
      {sp.err && <div className="mb-4"><Alert tone="red">{sp.err}</Alert></div>}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge tone={st.code === "available" ? "emerald" : st.code === "in_use" ? (st.overdue ? "red" : "indigo") : "amber"}>{st.label}</Badge>
        <span className="text-sm text-slate-600">Odometer tercatat: <b>{num(v.odometer)} km</b></span>
        {flags.map((f) => <Badge key={f.key} tone={f.state === "expired" ? "red" : "amber"}>{f.label.split(" (")[0]} {f.date ? fmtDate(f.date) : ""}</Badge>)}
      </div>
      {bookings.length === 0 && <Card><p className="text-sm text-slate-500">{isGa ? "Tidak ada booking aktif untuk kendaraan ini." : "Tidak ada tugas Anda untuk kendaraan ini. Check-out/check-in hanya bisa dilakukan oleh driver yang ditugaskan, pemohon yang setir sendiri, atau Admin GA."}</p></Card>}
      <div className="grid gap-4 lg:grid-cols-2">
        {bookings.map(({ b, name, driver, driverPhone }) => {
          const type = b.status === "assigned" ? "checkout" : "checkin";
          return (
            <Card key={b.id} title={<span>{type === "checkout" ? "Check-out (kendaraan keluar)" : "Check-in (kendaraan kembali)"} · <Link className="text-brand-700 hover:underline" href={`/booking/${b.id}`}>{b.code}</Link></span>}>
              <p className="mb-3 text-sm text-slate-600">
                {ridersOf(b).length > 1 ? (
                  <>
                    <b>Perjalanan gabungan · {ridersOf(b).reduce((a, r) => a + r.b.passengers, 0)} orang</b> · {b.destination}
                    {ridersOf(b).map((r) => <span key={r.b.id} className="block text-xs">{r.b.code} · {r.name} · {r.b.passengers} org</span>)}
                  </>
                ) : (
                  <>{name} · {b.destination}</>
                )}
                <br />
                {fmtDateTime(b.startAt)} s/d {fmtDateTime(b.endAt)}
                {b.status === "in_use" && b.endAt < now && <><br /><Badge tone="red">Terlambat kembali</Badge></>}
                <br />Driver: {driver ? `${driver} (${driverPhone})` : "setir sendiri"}
              </p>
              {(
                <form action={handover} className="grid gap-3 sm:grid-cols-2">
                  <input type="hidden" name="bookingId" value={b.id} />
                  <input type="hidden" name="type" value={type} />
                  <input type="hidden" name="token" value={token} />
                  <Field label="Odometer (km)"><input name="odometer" type="number" required min={v.odometer} defaultValue={v.odometer} className={input} /></Field>
                  <Field label="Level BBM">
                    <select name="fuelLevel" defaultValue={type === "checkout" ? 8 : 4} className={input}>
                      {[8, 7, 6, 5, 4, 3, 2, 1, 0].map((n) => <option key={n} value={n}>{n}/8 ({Math.round((n / 8) * 100)}%)</option>)}
                    </select>
                  </Field>
                  <Field label="Kondisi">
                    <select name="condition" className={input}>
                      <option>Baik</option><option>Ada lecet ringan</option><option>Perlu dicek bengkel</option><option>Kotor / perlu dicuci</option>
                    </select>
                  </Field>
                  <Field label="Catatan"><input name="note" className={input} /></Field>
                  <Field label="Foto kendaraan (opsional)" className="sm:col-span-2"><PhotoInput /></Field>
                  {type === "checkin" && (
                    <fieldset className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:col-span-2 sm:grid-cols-3">
                      <legend className="px-1 text-sm font-bold text-slate-700">Biaya perjalanan (isi sesuai struk)</legend>
                      <p className="text-xs text-slate-500 sm:col-span-3">Disetujui bersama perjalanan: voucher BBM {rupiah(budgetOf(b)?.voucher ?? 0)} · plafon tol/parkir/lain {rupiah(budgetOf(b)?.allowance ?? 0)}. Selama tidak melebihi, biaya langsung tercatat.</p>
                      <Field label="BBM (Rp)"><input name="fuel" type="number" min={0} className={input} /></Field>
                      <Field label="Liter BBM"><input name="fuelLiters" type="number" step="0.1" min={0} className={input} /></Field>
                      <Field label="Tol (Rp)"><input name="toll" type="number" min={0} className={input} /></Field>
                      <Field label="Parkir (Rp)"><input name="parking" type="number" min={0} className={input} /></Field>
                      <Field label="Lain-lain (Rp)"><input name="other" type="number" min={0} className={input} /></Field>
                      <Field label="Catatan biaya"><input name="costNote" className={input} /></Field>
                    </fieldset>
                  )}
                  <button className={`${btn.primary} sm:col-span-2`}>{type === "checkout" ? "Konfirmasi kendaraan keluar" : "Konfirmasi kendaraan kembali"}</button>
                </form>
              )}
            </Card>
          );
        })}
      </div>
    </>
  );
}
