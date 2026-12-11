import Link from "next/link";
import { and, asc, eq, gte, inArray, lt } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { PageHeader, Card, Field, Table, td, Badge, btn, input, Alert } from "@/components/ui";
import { SHIFT_LABEL, fmtDate, jktDate, addDays, fromJkt } from "@/lib/format";
import { saveSchedule, addLeave, deleteLeave } from "./actions";

export const metadata = { title: "Jadwal Driver" };

const DAY = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const dow = (d: string) => new Date(d + "T00:00:00Z").getUTCDay();
const ERR: Record<string, string> = { days: "Pilih minimal satu hari kerja.", leave: "Tanggal cuti tidak valid." };
const OK: Record<string, string> = { jadwal: "Jadwal disimpan.", cuti: "Cuti ditambahkan.", hapus: "Cuti dihapus." };

export default async function DriverSchedule({ searchParams }: { searchParams: Promise<{ d?: string; minggu?: string; ok?: string; err?: string }> }) {
  const sp = await searchParams;
  await requireRole("admin_ga");
  const db = await getDb();
  const today = jktDate();
  const base = /^\d{4}-\d{2}-\d{2}$/.test(sp.minggu || "") ? sp.minggu! : today;
  const monday = addDays(base, -((dow(base) + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const drivers = await db
    .select({ d: s.drivers, userId: s.users.id })
    .from(s.drivers)
    .leftJoin(s.users, eq(s.users.driverId, s.drivers.id))
    .where(eq(s.drivers.active, true))
    .orderBy(asc(s.drivers.name));
  const ids = drivers.map((x) => x.d.id);
  const leaves = ids.length ? await db.select().from(s.driverLeaves).where(gte(s.driverLeaves.endDate, addDays(monday, -60))) : [];
  const trips = ids.length
    ? await db
        .select({ driverId: s.bookings.driverId, startAt: s.bookings.startAt, endAt: s.bookings.endAt })
        .from(s.bookings)
        .where(and(inArray(s.bookings.status, ["assigned", "in_use", "returned"]), lt(s.bookings.startAt, fromJkt(addDays(monday, 7))), gte(s.bookings.endAt, fromJkt(monday))))
    : [];
  const sel = drivers.find((x) => String(x.d.id) === sp.d);
  const q = (o: Record<string, string>) => `/master/jadwal-driver?${new URLSearchParams({ ...(sp.d ? { d: sp.d } : {}), minggu: monday, ...o })}`;

  const cell = (d: typeof s.drivers.$inferSelect, day: string) => {
    const lv = leaves.find((l) => l.driverId === d.id && l.startDate <= day && l.endDate >= day);
    if (lv) return <Badge tone="amber">{lv.reason}</Badge>;
    if (!d.workDays.split(",").includes(String(dow(day)))) return <span className="text-xs text-slate-400">Libur</span>;
    const n = trips.filter((t) => t.driverId === d.id && jktDate(t.startAt) <= day && jktDate(t.endAt) >= day).length;
    return <span className="text-xs font-bold text-slate-700">Kerja{n ? <span className="ml-1 rounded bg-brand-50 px-1.5 py-0.5 text-[11px] text-brand-800">{n} trip</span> : ""}</span>;
  };

  return (
    <>
      <PageHeader
        title="Jadwal Driver"
        subtitle={`${drivers.length} driver aktif · minggu ${fmtDate(monday)} – ${fmtDate(week[6])}`}
        actions={
          <div className="flex items-center gap-1 text-sm">
            <Link className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 hover:bg-slate-50" href={q({ minggu: addDays(monday, -7) })}>‹ Minggu lalu</Link>
            <Link className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 hover:bg-slate-50" href={q({ minggu: today })}>Minggu ini</Link>
            <Link className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 hover:bg-slate-50" href={q({ minggu: addDays(monday, 7) })}>Minggu depan ›</Link>
          </div>
        }
      />
      {sp.ok && <div className="mb-3"><Alert tone="emerald">{OK[sp.ok] ?? "Tersimpan."}</Alert></div>}
      {sp.err && <div className="mb-3"><Alert tone="red">{ERR[sp.err] ?? "Gagal menyimpan."}</Alert></div>}

      {sel && (
        <Card title={`Atur jadwal · ${sel.d.name}`} className="mb-4" action={<Link href={q({ d: "" }).replace("d=&", "")} className={btn.ghost}>Tutup</Link>}>
          <div className="grid gap-6 lg:grid-cols-2">
            <form action={saveSchedule} className="space-y-3">
              <input type="hidden" name="driverId" value={sel.d.id} />
              <input type="hidden" name="minggu" value={monday} />
              <Field label="Shift">
                <select name="shift" defaultValue={sel.d.shift} className={input}>{Object.entries(SHIFT_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              </Field>
              <fieldset>
                <legend className="mb-1.5 text-sm font-bold text-slate-700">Hari kerja</legend>
                <div className="flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5, 6, 0].map((i) => (
                    <label key={i} className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm has-[:checked]:border-brand-700 has-[:checked]:bg-brand-50 has-[:checked]:font-bold">
                      <input type="checkbox" name="day" value={i} defaultChecked={sel.d.workDays.split(",").includes(String(i))} className="accent-brand-700" /> {DAY[i]}
                    </label>
                  ))}
                </div>
              </fieldset>
              <button className={btn.primary}>Simpan jadwal</button>
            </form>
            <div>
              <div className="mb-2 text-sm font-bold text-slate-700">Cuti / izin</div>
              <ul className="mb-3 divide-y divide-slate-100 text-sm">
                {leaves.filter((l) => l.driverId === sel.d.id && l.endDate >= addDays(today, -30)).map((l) => (
                  <li key={l.id} className="flex items-center justify-between py-1.5">
                    <span>{l.reason}: {fmtDate(l.startDate)} – {fmtDate(l.endDate)}</span>
                    <form action={deleteLeave}>
                      <input type="hidden" name="id" value={l.id} /><input type="hidden" name="driverId" value={sel.d.id} /><input type="hidden" name="minggu" value={monday} />
                      <button className="text-xs font-bold text-red-700 hover:underline">Hapus</button>
                    </form>
                  </li>
                ))}
              </ul>
              <form action={addLeave} className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
                <input type="hidden" name="driverId" value={sel.d.id} /><input type="hidden" name="minggu" value={monday} />
                <Field label="Dari"><input type="date" name="startDate" required className={input} /></Field>
                <Field label="Sampai"><input type="date" name="endDate" className={input} /></Field>
                <Field label="Jenis"><select name="reason" className={input}>{["Cuti", "Sakit", "Izin", "Pelatihan"].map((r) => <option key={r}>{r}</option>)}</select></Field>
                <button className={btn.secondary}>Tambah</button>
              </form>
            </div>
          </div>
        </Card>
      )}

      <Table head={["Driver", "Shift", ...week.map((d) => `${DAY[dow(d)]} ${d.slice(8)}/${d.slice(5, 7)}`), ""]} empty={!drivers.length}>
        {drivers.map(({ d, userId }) => (
          <tr key={d.id} className={`hover:bg-slate-50 ${String(d.id) === sp.d ? "bg-brand-50/60" : ""}`}>
            <td className={td}>
              {userId ? <Link href={`/master/karyawan/${userId}`} className="font-medium text-brand-700 hover:underline">{d.name}</Link> : <span className="font-medium">{d.name}</span>}
              <div className="text-xs text-slate-500">{d.pool}</div>
            </td>
            <td className={`${td} text-xs`}>{SHIFT_LABEL[d.shift]}</td>
            {week.map((day) => <td key={day} className={`${td} ${day === today ? "bg-amber-50/60" : ""}`}>{cell(d, day)}</td>)}
            <td className={td}><Link href={q({ d: String(d.id) })} className={btn.small}>Atur</Link></td>
          </tr>
        ))}
      </Table>
      <p className="mt-2 text-xs text-slate-500">Driver ditambahkan lewat Master → Employee dengan role Driver.</p>
    </>
  );
}
