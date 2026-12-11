import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { managementInsights, opexTrend, monthLabel, shiftMonth } from "@/lib/analytics";
import { Card, Stat, Table, td, Badge, btn, input } from "@/components/ui";
import { Download } from "lucide-react";
import { rupiah, num, jktDate, addDays, daysBetween, fmtDate } from "@/lib/format";


const C1 = "#257de0", C2 = "#f47230", C3 = "#00b894";
const juta = (n: number) => `Rp ${(n / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;

function HBar({ value, max, label, color = C1 }: { value: number; max: number; label: string; color?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="flex items-center gap-2" title={label}>
      <div className="h-2.5 flex-1 rounded-r bg-slate-100">
        <div className="h-full rounded-r" style={{ width: `${pct}%`, background: color }} />
      </div>
      <span className="w-28 shrink-0 text-right text-xs tabular-nums text-slate-700">{label}</span>
    </div>
  );
}

export async function GaDashboard({ from, to }: { from: string; to: string }) {
  const settings = await getSettings();
  const days = daysBetween(from, to) + 1;
  const prevTo = addDays(from, -1), prevFrom = addDays(from, -days);
  const [m, prev, trend] = await Promise.all([
    managementInsights({ from, to }, settings),
    managementInsights({ from: prevFrom, to: prevTo }, settings),
    opexTrend(to.slice(0, 7)),
  ]);
  // like-for-like: compare per day, since the current range may still be running
  const prevScaled = prev.days ? (prev.opex / prev.days) * m.days : 0;
  const delta = prevScaled ? ((m.opex - prevScaled) / prevScaled) * 100 : 0;
  const potential = m.reduceSaving + m.fuelWaste + m.carpoolSaving;
  const trendMax = Math.max(...trend.map((t) => t.variable + t.maint + t.fixed));
  const breakdown = [
    ["BBM", m.fuel], ["Tol", m.toll], ["Parkir", m.parking], ["Lain-lain", m.other], ["Perawatan & perbaikan", m.maintCost], ["Insiden", m.incidentCost], ["Biaya tetap kendaraan (sewa/penyusutan)", m.fixed],
  ] as [string, number][];
  const bMax = Math.max(...breakdown.map((b) => b[1]));
  const utilBuckets = [0, 10, 20, 30, 40, 50, 60].map((lo, i, arr) => {
    const hi = arr[i + 1] ?? 101;
    return { label: i === arr.length - 1 ? `≥${lo}%` : `${lo}–${hi}%`, n: m.util.filter((u) => u.pct >= lo && u.pct < hi).length, low: lo < settings.lowUtilizationPct };
  });
  const uMax = Math.max(...utilBuckets.map((b) => b.n));
  const toneCls = { red: "border-red-200 bg-red-50", amber: "border-amber-200 bg-amber-50", sky: "border-sky-200 bg-sky-50", emerald: "border-emerald-200 bg-emerald-50" };
  const today = jktDate();
  const presets: [string, string, string][] = [
    ["Bulan ini", today.slice(0, 8) + "01", today],
    ["30 hari", addDays(today, -29), today],
    ["Bulan lalu", shiftMonth(today.slice(0, 7), -1) + "-01", addDays(today.slice(0, 8) + "01", -1)],
    ["90 hari", addDays(today, -89), today],
  ];
  const ym = to.slice(0, 7);
  const cur = today.slice(0, 7);
  return (
    <>
      <section id="dashboard" className="mt-10">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-black text-slate-900">Dashboard OPEX & efisiensi</h2>
            <p className="text-sm text-slate-500">{fmtDate(from)} – {fmtDate(to)} · {days} hari</p>
          </div>
        </div>
        <form action="/" className="mb-4 flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-[0_1px_3px_rgba(16,24,40,0.06)]">
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-slate-600">Dari</span>
            <input type="date" name="dari" defaultValue={from} max={today} className={input} />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-bold text-slate-600">Sampai</span>
            <input type="date" name="sampai" defaultValue={to} max={today} className={input} />
          </label>
          <button className={btn.primary}>Tampilkan</button>
          <div className="flex flex-wrap gap-1.5">
            {presets.map(([l, f, tt]) => (
              <Link key={l} href={`/?dari=${f}&sampai=${tt}#dashboard`} className={`rounded-full border px-3 py-1 text-xs font-bold ${f === from && tt === to ? "border-brand-700 bg-brand-50 text-brand-800" : "border-slate-300 text-slate-600 hover:border-brand-600"}`}>{l}</Link>
            ))}
          </div>
        </form>
      <div className="mb-5 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white px-5 py-3.5 shadow-[0_1px_3px_rgba(16,24,40,0.06)]">
        <span className="mr-2 flex items-center gap-2 text-sm font-bold text-slate-800"><Download className="h-4 w-4" aria-hidden /> Download report periode ini (CSV/Excel):</span>
        {[["kendaraan", "Per kendaraan"], ["divisi", "Per divisi"], ["driver", "Per driver"], ["booking", "Daftar booking"]].map(([k, l]) => (
          <a key={k} href={`/api/export?type=${k}&dari=${from}&sampai=${to}`} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-700 hover:border-brand-600 hover:text-brand-700">{l}</a>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="OPEX kendaraan" value={juta(m.opex)} tone="indigo" hint={<span className={delta > 0 ? "text-red-700" : "text-emerald-700"}>{delta > 0 ? "▲" : "▼"} {Math.abs(delta).toFixed(1)}% vs {days} hari sebelumnya</span>} />
        <Stat label="Biaya per km" value={rupiah(m.costPerKm)} tone={m.costPerKm > settings.costPerKmBenchmark ? "red" : "emerald"} hint={`BBM, tol, parkir & perawatan · patokan ${rupiah(settings.costPerKmBenchmark)} · ${num(m.totalKm)} km`} />
        <Stat label="Utilisasi armada" value={`${m.avgUtil.toFixed(1)}%`} tone="sky" hint={`Jam terpakai vs jam operasional hari kerja · puncak ${m.peak} dari ${m.activeVehicles} unit bersamaan`} />
        <Stat label="Potensi penghematan" value={juta(potential)} tone="emerald" hint="Armada (per bulan) + BBM + carpool di periode ini" />
      </div>


      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title="Tren OPEX 6 bulan">
          <div className="mb-3 flex flex-wrap gap-4 text-xs text-slate-600">
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: C1 }} /> Biaya perjalanan</span>
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: C2 }} /> Perawatan</span>
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: C3 }} /> Biaya tetap</span>
          </div>
          <div className="flex h-56 items-end gap-3 border-b border-slate-200">
            {trend.map((t) => {
              const total = t.variable + t.maint + t.fixed;
              return (
                <div key={t.ym} className="group relative flex h-full flex-1 flex-col justify-end" title={`${monthLabel(t.ym)}: total ${rupiah(total)} · perjalanan ${rupiah(t.variable)} · perawatan ${rupiah(t.maint)} · tetap ${rupiah(t.fixed)}`}>
                  <span className="mb-1 text-center text-[11px] tabular-nums text-slate-600">{juta(total).replace("Rp ", "")}</span>
                  <div className="flex flex-col gap-[2px]" style={{ height: `${(total / trendMax) * 85}%` }}>
                    <div className="rounded-t" style={{ flexGrow: t.fixed, background: C3 }} />
                    <div style={{ flexGrow: t.maint, background: C2 }} />
                    <div style={{ flexGrow: t.variable, background: C1 }} />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-1 flex gap-3">
            {trend.map((t) => (
              <span key={t.ym} className={`flex-1 text-center text-xs ${t.ym === ym ? "font-semibold text-slate-900" : "text-slate-500"}`}>{monthLabel(t.ym).slice(0, 3)}{t.ym === cur ? "*" : ""}</span>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-500">* bulan berjalan. Arahkan kursor ke batang untuk rincian.</p>
        </Card>

        <Card title="Komposisi OPEX">
          <div className="space-y-2.5">
            {breakdown.map(([k, v]) => (
              <div key={k}>
                <div className="mb-0.5 flex justify-between text-xs text-slate-600"><span>{k}</span><span>{m.opex ? ((v / m.opex) * 100).toFixed(1) : 0}%</span></div>
                <HBar value={v} max={bMax} label={rupiah(v)} />
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500">{num(m.liters)} liter BBM · {m.trips} perjalanan · pajak/KIR dibayar {rupiah(m.taxCost)} (tidak dihitung di OPEX).</p>
        </Card>

        <Card title="Biaya perjalanan per divisi vs anggaran">
          <div className="space-y-2.5">
            {m.divRows.map((d) => (
              <div key={d.d.id}>
                <div className="mb-0.5 flex justify-between text-xs text-slate-600">
                  <span>{d.d.code} · {d.d.name} <span className="text-slate-400">({d.d.costCenter})</span></span>
                  <span className={d.pct > 100 ? "font-semibold text-red-700" : ""}>{Math.round(d.pct)}% dari {juta(d.budget)}</span>
                </div>
                <HBar value={d.cost} max={Math.max(...m.divRows.map((x) => Math.max(x.cost, x.budget)))} label={rupiah(d.cost)} color={d.pct > 100 ? "#e5484d" : C1} />
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500">Anggaran bulanan diprorata sesuai jumlah hari periode. Ubah anggaran di Master → Divisi & Cost Center.</p>
        </Card>

        <Card title="Sebaran utilisasi kendaraan">
          <div className="flex h-40 items-end gap-2 border-b border-slate-200">
            {utilBuckets.map((b) => (
              <div key={b.label} className="flex h-full flex-1 flex-col justify-end" title={`${b.n} kendaraan dengan utilisasi ${b.label}`}>
                <span className="mb-1 text-center text-[11px] tabular-nums text-slate-600">{b.n}</span>
                <div className="rounded-t" style={{ height: `${uMax ? (b.n / uMax) * 80 : 0}%`, background: b.low ? C2 : C1 }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex gap-2">{utilBuckets.map((b) => <span key={b.label} className="flex-1 text-center text-[11px] text-slate-500">{b.label}</span>)}</div>
          <p className="mt-2 text-xs text-slate-600">
            <i className="mr-1 inline-block h-2 w-2 rounded-sm" style={{ background: C2 }} />Di bawah ambang {settings.lowUtilizationPct}%: <b>{m.low.length}</b> kendaraan. Kebutuhan puncak {m.peak} unit (+20% cadangan = {Math.ceil(m.peak * 1.2)}).
          </p>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card title={`Kandidat pengurangan armada (${m.reducible} unit · hemat ${juta(m.reduceSaving)}/bulan)`}>
          {m.reducible === 0 ? (
            <p className="text-sm text-slate-500">Utilisasi cukup merata, tidak ada rekomendasi pengurangan.</p>
          ) : (
            <Table head={["Kendaraan", "Utilisasi", "Perjalanan", "Biaya tetap/bln"]}>
              {m.low.slice(0, m.reducible).slice(0, 12).map((x) => (
                <tr key={x.v.id}>
                  <td className={td}><b>{x.v.plate}</b><div className="text-xs text-slate-500">{x.v.brand} {x.v.model} · {x.v.year}</div></td>
                  <td className={td}>{x.pct.toFixed(1)}%</td>
                  <td className={td}>{x.trips}</td>
                  <td className={td}>{rupiah(x.v.monthlyFixedCost)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
        <Card title={`BBM boros (${m.fuelEff.length} kendaraan · kelebihan ${juta(m.fuelWaste)})`}>
          {m.fuelEff.length === 0 ? (
            <p className="text-sm text-slate-500">Semua kendaraan dalam batas standar konsumsi.</p>
          ) : (
            <Table head={["Kendaraan", "Aktual", "Standar", "Kelebihan biaya"]}>
              {m.fuelEff.slice(0, 10).map((x) => (
                <tr key={x.v.id}>
                  <td className={td}><b>{x.v.plate}</b><div className="text-xs text-slate-500">{x.v.brand} {x.v.model}</div></td>
                  <td className={td}><Badge tone="red">{x.kmpl.toFixed(1)} km/L</Badge></td>
                  <td className={td}>{x.ref} km/L</td>
                  <td className={td}>{rupiah(x.waste)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
        <Card title="Beban kerja driver">
          <p className="mb-2 text-xs text-slate-500">Rata-rata {num(m.avgDh)} jam per driver pada periode ini.</p>
          <div className="space-y-1.5">
            {[...m.dUtil].sort((a, b) => b.hours - a.hours).map((x) => (
              <div key={x.d.id} className="grid grid-cols-[140px_1fr] items-center gap-2 text-xs">
                <span className="truncate text-slate-700">{x.d.name}</span>
                <HBar value={x.hours} max={Math.max(...m.dUtil.map((d) => d.hours))} label={`${num(x.hours)} jam · ${x.trips} trip`} color={x.hours > m.avgDh * 1.4 ? C2 : C1} />
              </div>
            ))}
          </div>
        </Card>
        <div className="space-y-4">
          <Card title="Perawatan tertinggi (6 bulan)">
            <ul className="divide-y divide-slate-100 text-sm">
              {m.heavyMaint.map((x) => (
                <li key={x.v.id} className="flex justify-between py-1.5"><span><b>{x.v.plate}</b> <span className="text-xs text-slate-500">{x.v.brand} {x.v.model} · {x.v.year}</span></span><span className="tabular-nums">{rupiah(x.cost)}</span></li>
              ))}
            </ul>
          </Card>
          <Card title="Proses & layanan">
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-xs text-slate-500">Rata-rata waktu approval</dt><dd className="font-semibold">{num(m.avgApprovalH, 1)} jam</dd></div>
              <div><dt className="text-xs text-slate-500">Approval tertunda &gt; {settings.staleApprovalDays} hari</dt><dd className="font-semibold">{m.stale}</dd></div>
              <div><dt className="text-xs text-slate-500">Dibatalkan / ditolak</dt><dd className="font-semibold">{m.cancelled} / {m.rejected} dari {m.totalBookings}</dd></div>
              <div><dt className="text-xs text-slate-500">Terlambat kembali (&gt;30 menit)</dt><dd className="font-semibold">{m.lateReturns} perjalanan</dd></div>
              <div><dt className="text-xs text-slate-500">Rating driver</dt><dd className="font-semibold">{m.ratingDriver.toFixed(2)} / 5</dd></div>
              <div><dt className="text-xs text-slate-500">Rating layanan GA</dt><dd className="font-semibold">{m.ratingGa.toFixed(2)} / 5</dd></div>
              <div><dt className="text-xs text-slate-500">Potensi gabung perjalanan</dt><dd className="font-semibold">{m.carpoolPairs} pasang · {juta(m.carpoolSaving)}</dd></div>
            </dl>
          </Card>
        </div>
      </div>
      <Card title="Insight" className="mt-4">
        <ul className="space-y-2">
          {m.insights.map((i, k) => (
            <li key={k} className={`rounded-lg border px-3 py-2 text-sm text-slate-800 ${toneCls[i.tone]}`}>{i.text}</li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-500">Disusun otomatis dari aturan (tanpa AI). Ambang bisa diatur di Master → Setup.</p>
      </Card>
      </section>
    </>
  );
}
