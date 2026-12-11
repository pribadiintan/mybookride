import Link from "next/link";
import { and, eq, gt, inArray, lt } from "drizzle-orm";
import { requireRole, canSeePrivate } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { fleetSnapshot, docFlags, hasBlockingDocs, loadMaintenance } from "@/lib/domain";
import { getSettings } from "@/lib/settings";
import { Badge, PageHeader, Table, td, input, btn, Pager } from "@/components/ui";
import { fmtDateTime, fmtDate, SHIFT_LABEL, jktDate, fromJkt, addDays } from "@/lib/format";

export const metadata = { title: "Ketersediaan" };

const VTONE: Record<string, string> = { available: "emerald", in_use: "indigo", booked: "sky", maintenance: "amber", inactive: "slate" };
const DTONE: Record<string, string> = { available: "emerald", on_duty: "indigo", leave: "amber", off_shift: "slate", inactive: "slate" };

type SP = { tab?: string; status?: string; type?: string; q?: string; page?: string; date?: string; pool?: string };

export default async function Availability({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const user = await requireRole("admin_ga");
  const settings = await getSettings();
  const tab = sp.tab || "kendaraan";
  const now = new Date();
  const snap = await fleetSnapshot(now);
  const tabs = [
    ["kendaraan", "Kendaraan"],
    ["driver", "Driver"],
    ["jadwal", "Jadwal harian"],
  ];
  const qs = (o: Partial<SP>) => {
    const p = new URLSearchParams();
    const m = { ...sp, ...o };
    Object.entries(m).forEach(([k, v]) => v && p.set(k, String(v)));
    return `/ketersediaan?${p}`;
  };

  return (
    <>
      <PageHeader title="Ketersediaan" subtitle={`Status per ${fmtDateTime(now)} WIB. Data diperbarui setiap kali halaman dibuka.`} />
      <div className="mb-4 flex gap-1 border-b border-slate-200">
        {tabs.map(([k, l]) => (
          <Link key={k} href={`/ketersediaan?tab=${k}`} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === k ? "border-brand-700 text-brand-800" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
            {l}
          </Link>
        ))}
      </div>
      {tab === "kendaraan" && <VehiclesTab sp={sp} snap={snap} settings={settings} qs={qs} />}
      {tab === "driver" && <DriversTab snap={snap} sp={sp} />}
      {tab === "jadwal" && <Timeline sp={sp} privateOk={canSeePrivate(user)} />}
    </>
  );
}

function VehiclesTab({ sp, snap, settings, qs }: { sp: SP; snap: Awaited<ReturnType<typeof fleetSnapshot>>; settings: Awaited<ReturnType<typeof getSettings>>; qs: (o: Partial<SP>) => string }) {
  let rows = snap.vStates;
  const st = sp.status || "";
  if (st === "overdue") rows = rows.filter((x) => x.st.code === "in_use" && x.st.overdue);
  else if (st === "in_use") rows = rows.filter((x) => x.st.code === "in_use" && !x.st.overdue);
  else if (st) rows = rows.filter((x) => x.st.code === st);
  if (sp.type) rows = rows.filter((x) => x.v.type === sp.type);
  if (sp.pool) rows = rows.filter((x) => x.v.pool === sp.pool);
  if (sp.q) {
    const q = sp.q.toLowerCase();
    rows = rows.filter((x) => `${x.v.plate} ${x.v.brand} ${x.v.model}`.toLowerCase().includes(q));
  }
  const page = Math.max(1, Number(sp.page) || 1);
  const per = 40;
  const pages = Math.ceil(rows.length / per);
  const shown = rows.slice((page - 1) * per, page * per);
  const types = [...new Set(snap.vehicles.map((v) => v.type))].sort();
  const pools = [...new Set(snap.vehicles.map((v) => v.pool))];
  const statusOpts = [
    ["", "Semua status"],
    ["available", "Tersedia"],
    ["in_use", "Sedang dipakai"],
    ["overdue", "Terlambat kembali"],
    ["booked", "Dipesan"],
    ["maintenance", "Perawatan"],
    ["inactive", "Nonaktif"],
  ];
  return (
    <>
      <form className="mb-3 grid gap-2 sm:grid-cols-5" action="/ketersediaan">
        <input type="hidden" name="tab" value="kendaraan" />
        <input name="q" defaultValue={sp.q} placeholder="Cari plat / merek / model" className={`${input} sm:col-span-2`} />
        <select name="status" defaultValue={st} className={input}>
          {statusOpts.map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </select>
        <select name="type" defaultValue={sp.type || ""} className={input}>
          <option value="">Semua tipe</option>
          {types.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <div className="flex gap-2">
          <select name="pool" defaultValue={sp.pool || ""} className={input}>
            <option value="">Semua pool</option>
            {pools.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <button className={btn.secondary}>Filter</button>
        </div>
      </form>
      <p className="mb-2 text-sm text-slate-500">{rows.length} kendaraan</p>
      <Table head={["Kendaraan", "Tipe", "Pool", "Status", "Dipakai oleh / jadwal berikut", "Dokumen"]} empty={!shown.length}>
        {shown.map(({ v, st }) => {
          const flags = docFlags(v, settings.docReminderDays).filter((f) => f.state !== "ok");
          const blocked = settings.blockExpiredDocs && hasBlockingDocs(flags);
          return (
            <tr key={v.id}>
              <td className={td}>
                <div className="font-medium text-slate-900">{v.plate}</div>
                <div className="text-xs text-slate-500">
                  {v.brand} {v.model}
                </div>
              </td>
              <td className={td}>
                {v.type} · {v.seats} kursi
              </td>
              <td className={`${td} text-xs`}>{v.pool}</td>
              <td className={td}>
                <Badge tone={st.code === "in_use" && st.overdue ? "red" : VTONE[st.code]}>{st.label}</Badge>
                {blocked && st.code !== "inactive" && (
                  <div className="mt-1">
                    <Badge tone="red">Tidak bisa ditugaskan</Badge>
                  </div>
                )}
              </td>
              <td className={`${td} text-xs`}>
                {st.code === "in_use" || st.code === "booked" ? (
                  <>
                    <div className="font-medium text-slate-800">{st.booking.requesterName}</div>
                    <div className="text-slate-500">
                      {st.booking.destination} · s/d {fmtDateTime(st.booking.endAt)}
                    </div>
                  </>
                ) : st.code === "maintenance" ? (
                  <span className="text-slate-500">Di bengkel s/d {fmtDate(st.until)}</span>
                ) : st.code === "available" && st.next ? (
                  <span className="text-slate-500">Berikutnya: {fmtDateTime(st.next.startAt)}</span>
                ) : (
                  <span className="text-slate-400">-</span>
                )}
              </td>
              <td className={td}>
                <div className="flex flex-wrap gap-1">
                  {flags.length === 0 ? (
                    <Badge tone="emerald">Lengkap</Badge>
                  ) : (
                    flags.map((f) => (
                      <Badge key={f.key} tone={f.state === "expired" ? "red" : "amber"}>
                        {f.label.split(" (")[0]}
                        {f.date ? ` ${fmtDate(f.date)}` : ""}
                      </Badge>
                    ))
                  )}
                </div>
              </td>
            </tr>
          );
        })}
      </Table>
      <Pager page={page} pages={pages} base={qs({ page: undefined })} />
    </>
  );
}

function DriversTab({ snap, sp }: { snap: Awaited<ReturnType<typeof fleetSnapshot>>; sp: SP }) {
  let rows = snap.dStates;
  if (sp.status) rows = rows.filter((x) => x.st.code === sp.status);
  const order: Record<string, number> = { available: 0, on_duty: 1, off_shift: 2, leave: 3, inactive: 4 };
  rows = [...rows].sort((a, b) => order[a.st.code] - order[b.st.code]);
  const counts = (c: string) => snap.dStates.filter((x) => x.st.code === c).length;
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2 text-sm">
        {[
          ["", "Semua", snap.dStates.length],
          ["available", "Tersedia", counts("available")],
          ["on_duty", "Bertugas", counts("on_duty")],
          ["off_shift", "Di luar shift", counts("off_shift")],
          ["leave", "Cuti/sakit", counts("leave")],
          ["inactive", "Nonaktif", counts("inactive")],
        ].map(([k, l, c]) => (
          <Link key={String(k)} href={`/ketersediaan?tab=driver${k ? `&status=${k}` : ""}`} className={`rounded-full border px-3 py-1 ${(sp.status || "") === k ? "border-brand-700 bg-brand-50 text-brand-800" : "border-slate-300 bg-white text-slate-600"}`}>
            {l} <span className="tabular-nums">({c})</span>
          </Link>
        ))}
      </div>
      <Table head={["Driver", "No. HP", "Shift", "Pool", "Status", "Keterangan"]} empty={!rows.length}>
        {rows.map(({ d, st }) => (
          <tr key={d.id}>
            <td className={td}>
              <div className="font-medium text-slate-900">{d.name}</div>
              <div className="text-xs text-slate-500">{d.empNo}</div>
            </td>
            <td className={td}>
              <a href={`tel:${d.phone}`} className="text-brand-700 hover:underline">
                {d.phone}
              </a>
            </td>
            <td className={`${td} text-xs`}>{SHIFT_LABEL[d.shift]}</td>
            <td className={`${td} text-xs`}>{d.pool}</td>
            <td className={td}>
              <Badge tone={DTONE[st.code]}>{st.label}</Badge>
            </td>
            <td className={`${td} text-xs text-slate-600`}>
              {st.code === "on_duty" && st.booking ? (
                <>
                  {st.booking.destination} · s/d {fmtDateTime(st.booking.endAt)}
                </>
              ) : st.until ? (
                <>s/d {fmtDate(st.until)}</>
              ) : (
                "-"
              )}
            </td>
          </tr>
        ))}
      </Table>
    </>
  );
}

async function Timeline({ sp, privateOk }: { sp: SP; privateOk: boolean }) {
  void privateOk;
  const db = await getDb();
  const date = sp.date || jktDate();
  const H0 = 5, H1 = 23;
  const dayStart = fromJkt(date, `${String(H0).padStart(2, "0")}:00`);
  const dayEnd = fromJkt(date, `${H1}:00`);
  const span = dayEnd.getTime() - dayStart.getTime();
  const who = sp.type === "driver" ? "driver" : "vehicle";
  const [vehicles, drivers, bookings, maint] = await Promise.all([
    db.select().from(s.vehicles).where(eq(s.vehicles.active, true)).orderBy(s.vehicles.plate),
    db.select().from(s.drivers).where(eq(s.drivers.active, true)).orderBy(s.drivers.name),
    db
      .select({ id: s.bookings.id, vehicleId: s.bookings.vehicleId, driverId: s.bookings.driverId, startAt: s.bookings.startAt, endAt: s.bookings.endAt, status: s.bookings.status, destination: s.bookings.destination, requester: s.users.name })
      .from(s.bookings)
      .innerJoin(s.users, eq(s.users.id, s.bookings.requesterId))
      .where(and(inArray(s.bookings.status, ["assigned", "in_use", "returned"]), lt(s.bookings.startAt, dayEnd), gt(s.bookings.endAt, dayStart))),
    loadMaintenance(date, date),
  ]);
  const q = (sp.q || "").toLowerCase();
  const rowsAll =
    who === "vehicle"
      ? vehicles.filter((v) => !q || `${v.plate} ${v.model}`.toLowerCase().includes(q)).map((v) => ({ id: v.id, label: v.plate, sub: `${v.brand} ${v.model.split(" ")[0]} · ${v.seats} kursi` }))
      : drivers.filter((d) => !q || d.name.toLowerCase().includes(q)).map((d) => ({ id: d.id, label: d.name, sub: SHIFT_LABEL[d.shift] }));
  const onlyBusy = (sp.status ?? "busy") === "busy";
  const rowsF = onlyBusy ? rowsAll.filter((r) => bookings.some((b) => (who === "vehicle" ? b.vehicleId : b.driverId) === r.id)) : rowsAll;
  const page = Math.max(1, Number(sp.page) || 1);
  const per = 40;
  const rows = rowsF.slice((page - 1) * per, page * per);
  const pct = (d: Date) => Math.max(0, Math.min(100, ((d.getTime() - dayStart.getTime()) / span) * 100));
  const now = new Date();
  const nowPct = now > dayStart && now < dayEnd ? pct(now) : null;
  const hours = Array.from({ length: H1 - H0 }, (_, i) => H0 + i);
  const base = `/ketersediaan?tab=jadwal&date=${date}${sp.type ? `&type=${sp.type}` : ""}${sp.q ? `&q=${sp.q}` : ""}${sp.status ? `&status=${sp.status}` : ""}`;
  return (
    <>
      <form action="/ketersediaan" className="mb-3 flex flex-wrap items-end gap-2">
        <input type="hidden" name="tab" value="jadwal" />
        <div className="flex gap-1">
          <Link className={btn.small} href={`/ketersediaan?tab=jadwal&date=${addDays(date, -1)}${sp.type ? `&type=${sp.type}` : ""}`}>‹</Link>
          <div className="w-44"><input type="date" name="date" defaultValue={date} className={input} /></div>
          <Link className={btn.small} href={`/ketersediaan?tab=jadwal&date=${addDays(date, 1)}${sp.type ? `&type=${sp.type}` : ""}`}>›</Link>
        </div>
        <div className="w-40"><select name="type" defaultValue={who === "driver" ? "driver" : ""} className={input}>
          <option value="">Per kendaraan</option>
          <option value="driver">Per driver</option>
        </select></div>
        <div className="w-48"><select name="status" defaultValue={sp.status ?? "busy"} className={input}>
          <option value="busy">Hanya yang terjadwal</option>
          <option value="all">Tampilkan semua</option>
        </select></div>
        <div className="w-44"><input name="q" defaultValue={sp.q} placeholder="Cari" className={input} /></div>
        <button className={btn.secondary}>Tampilkan</button>
      </form>
      <div className="mb-2 flex flex-wrap gap-3 text-xs text-slate-600">
        <span className="flex items-center gap-1"><i className="h-3 w-3 rounded-sm bg-indigo-500" /> Sedang dipakai</span>
        <span className="flex items-center gap-1"><i className="h-3 w-3 rounded-sm bg-sky-400" /> Dijadwalkan</span>
        <span className="flex items-center gap-1"><i className="h-3 w-3 rounded-sm bg-slate-300" /> Selesai</span>
        <span className="flex items-center gap-1"><i className="h-3 w-3 rounded-sm bg-amber-400" /> Perawatan</span>
        <span className="flex items-center gap-1"><i className="h-3 w-0.5 bg-red-500" /> Sekarang</span>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="min-w-[900px]">
          <div className="sticky top-0 grid grid-cols-[200px_1fr] border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
            <div className="px-3 py-2 font-semibold uppercase tracking-wide">{who === "vehicle" ? "Kendaraan" : "Driver"}</div>
            <div className="relative h-8">
              {hours.map((h) => (
                <span key={h} className="absolute top-2 -translate-x-1/2 tabular-nums" style={{ left: `${((h - H0) / (H1 - H0)) * 100}%` }}>
                  {String(h).padStart(2, "0")}
                </span>
              ))}
            </div>
          </div>
          {rows.map((r) => {
            const bs = bookings.filter((b) => (who === "vehicle" ? b.vehicleId : b.driverId) === r.id);
            const ms = who === "vehicle" ? maint.filter((m) => m.vehicleId === r.id) : [];
            return (
              <div key={r.id} className="grid grid-cols-[200px_1fr] border-b border-slate-100 last:border-0">
                <div className="px-3 py-1.5">
                  <div className="text-sm font-medium text-slate-800">{r.label}</div>
                  <div className="truncate text-[11px] text-slate-500">{r.sub}</div>
                </div>
                <div className="relative" style={{ backgroundImage: "repeating-linear-gradient(to right, #f1f5f9 0, #f1f5f9 1px, transparent 1px, transparent calc(100% / 18))" }}>
                  {ms.map((m) => (
                    <div key={`m${m.id}`} className="absolute inset-y-1.5 left-0 right-0 rounded bg-amber-300/80 px-2 text-[11px] leading-6 text-amber-950" title="Perawatan">
                      Perawatan ({m.type})
                    </div>
                  ))}
                  {bs.map((b) => {
                    const l = pct(b.startAt), w = Math.max(1.5, pct(b.endAt) - l);
                    const c = b.status === "in_use" ? (b.endAt < now ? "bg-red-500 text-white" : "bg-indigo-500 text-white") : b.status === "assigned" ? "bg-sky-400 text-sky-950" : "bg-slate-300 text-slate-700";
                    return (
                      <Link key={b.id} href={`/booking/${b.id}`} className={`absolute inset-y-1.5 overflow-hidden truncate rounded px-1.5 text-[11px] leading-6 ${c}`} style={{ left: `${l}%`, width: `${w}%` }} title={`${b.requester} · ${b.destination} · ${fmtDateTime(b.startAt)}–${fmtDateTime(b.endAt)}`}>
                        {b.requester.split(" ")[0]} · {b.destination}
                      </Link>
                    );
                  })}
                  {nowPct != null && <div className="absolute inset-y-0 w-0.5 bg-red-500" style={{ left: `${nowPct}%` }} />}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <Pager page={page} pages={Math.ceil(rowsF.length / per)} base={base} />
    </>
  );
}
