import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { requireUser, hasRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { getSettings } from "@/lib/settings";
import { docFlags, fleetSnapshot } from "@/lib/domain";
import { Card, PageHeader, Badge, btn, input, Alert, Field } from "@/components/ui";
import { fmtDateTime, fmtDate, num } from "@/lib/format";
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
  const bookings = await db
    .select({ b: s.bookings, name: s.users.name, driver: s.drivers.name, driverPhone: s.drivers.phone })
    .from(s.bookings)
    .innerJoin(s.users, eq(s.users.id, s.bookings.requesterId))
    .leftJoin(s.drivers, eq(s.drivers.id, s.bookings.driverId))
    .where(and(eq(s.bookings.vehicleId, v.id), inArray(s.bookings.status, ["assigned", "in_use"])))
    .orderBy(s.bookings.startAt);
  const flags = docFlags(v, settings.docReminderDays).filter((f) => f.state !== "ok");
  const now = new Date();
  return (
    <>
      <PageHeader title={`${v.plate}`} subtitle={`${v.brand} ${v.model} · ${v.color} · ${v.pool}`} actions={<Link href="/serah-terima" className={btn.secondary}>Kembali</Link>} />
      {sp.err && <div className="mb-4"><Alert tone="red">{sp.err}</Alert></div>}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge tone={st.code === "available" ? "emerald" : st.code === "in_use" ? (st.overdue ? "red" : "indigo") : "amber"}>{st.label}</Badge>
        <span className="text-sm text-slate-600">Odometer tercatat: <b>{num(v.odometer)} km</b></span>
        {flags.map((f) => <Badge key={f.key} tone={f.state === "expired" ? "red" : "amber"}>{f.label.split(" (")[0]} {f.date ? fmtDate(f.date) : ""}</Badge>)}
      </div>
      {!isGa && <Alert tone="sky">Serah terima hanya bisa dikonfirmasi oleh Admin GA. Halaman ini menampilkan status kendaraan.</Alert>}
      {bookings.length === 0 && <Card><p className="text-sm text-slate-500">Tidak ada booking aktif untuk kendaraan ini.</p></Card>}
      <div className="grid gap-4 lg:grid-cols-2">
        {bookings.map(({ b, name, driver, driverPhone }) => {
          const type = b.status === "assigned" ? "checkout" : "checkin";
          return (
            <Card key={b.id} title={<span>{type === "checkout" ? "Check-out (kendaraan keluar)" : "Check-in (kendaraan kembali)"} · <Link className="text-brand-700 hover:underline" href={`/booking/${b.id}`}>{b.code}</Link></span>}>
              <p className="mb-3 text-sm text-slate-600">
                {name} · {b.destination}<br />
                {fmtDateTime(b.startAt)} s/d {fmtDateTime(b.endAt)}
                {b.status === "in_use" && b.endAt < now && <><br /><Badge tone="red">Terlambat kembali</Badge></>}
                <br />Driver: {driver ? `${driver} (${driverPhone})` : "setir sendiri"}
              </p>
              {isGa && (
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
