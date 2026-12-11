import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { managementInsights, opexSeries, shiftMonth } from "@/lib/analytics";
import { Card, Stat, Table, td, Badge, btn, input } from "@/components/ui";
import { Download, Wallet, Fuel, CarFront, Users, UserRound, Wrench, Gauge, Clock, Ticket, CheckCircle2, type LucideIcon } from "lucide-react";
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
    opexSeries({ from, to }),
  ]);
  // like-for-like: compare per day, since the current range may still be running
  const prevScaled = prev.days ? (prev.opex / prev.days) * m.days : 0;
  const delta = prevScaled ? ((m.opex - prevScaled) / prevScaled) * 100 : 0;
  const potential = m.reduceSaving + m.fuelWaste + m.carpoolSaving;
  const trendMax = Math.max(1, ...trend.rows.map((t) => t.variable + t.maint + t.fixed));
  const breakdown = [
    ["BBM", m.fuel], ["Tol", m.toll], ["Parkir", m.parking], ["Lain-lain", m.other], ["Perawatan rutin", m.routineMaint], ["Perbaikan dari laporan insiden", m.incidentCost], ["Biaya tetap kendaraan (sewa/penyusutan)", m.fixed],
  ] as [string, number][];
  const bMax = Math.max(...breakdown.map((b) => b[1]));
  const lowPct = settings.lowUtilizationPct;
  const utilGroups = [
    { key: "jarang", label: "Jarang dipakai", hint: `di bawah ${lowPct}%`, n: m.util.filter((u) => u.pct < lowPct).length, color: C2 },
    { key: "normal", label: "Normal", hint: `${lowPct}–50%`, n: m.util.filter((u) => u.pct >= lowPct && u.pct < 50).length, color: C1 },
    { key: "sibuk", label: "Sibuk", hint: "50% ke atas", n: m.util.filter((u) => u.pct >= 50).length, color: C3 },
  ];
  const utilTotal = Math.max(1, utilGroups.reduce((a, g) => a + g.n, 0));
  const bTot = m.divRows.reduce((a, d) => ({ budget: a.budget + d.budget, cost: a.cost + d.cost }), { budget: 0, cost: 0 });
  const bPct = bTot.budget ? (bTot.cost / bTot.budget) * 100 : 0;
  const budgetState = (pct: number) => (pct > 100 ? { label: "Over", tone: "red" as const } : pct >= 80 ? { label: "Mendekati batas", tone: "amber" as const } : { label: "Hemat", tone: "emerald" as const });
  const ICON: Record<string, LucideIcon> = { budget: Wallet, fuel: Fuel, car: CarFront, carpool: Users, driver: UserRound, wrench: Wrench, load: Gauge, clock: Clock, voucher: Ticket, ok: CheckCircle2 };
  const tone = {
    red: { card: "border-red-200 bg-red-50/60", icon: "bg-red-100 text-red-700", value: "text-red-700" },
    amber: { card: "border-amber-200 bg-amber-50/60", icon: "bg-amber-100 text-amber-700", value: "text-amber-800" },
    sky: { card: "border-sky-200 bg-sky-50/60", icon: "bg-sky-100 text-sky-700", value: "text-sky-800" },
    emerald: { card: "border-emerald-200 bg-emerald-50/60", icon: "bg-emerald-100 text-emerald-700", value: "text-emerald-800" },
  };
  const today = jktDate();
  const presets: [string, string, string][] = [
    ["Bulan ini", today.slice(0, 8) + "01", today],
    ["30 hari", addDays(today, -29), today],
    ["Bulan lalu", shiftMonth(today.slice(0, 7), -1) + "-01", addDays(today.slice(0, 8) + "01", -1)],
    ["90 hari", addDays(today, -89), today],
  ];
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
        <Card title="OPEX">
          <div className="mb-3 flex flex-wrap gap-4 text-xs text-slate-600">
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: C1 }} /> Biaya perjalanan</span>
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: C2 }} /> Perawatan</span>
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: C3 }} /> Biaya tetap</span>
          </div>
          <div className={`flex h-56 items-end border-b border-slate-200 ${trend.rows.length > 10 ? "gap-1" : "gap-3"}`}>
            {trend.rows.map((t) => {
              const total = t.variable + t.maint + t.fixed;
              return (
                <div key={t.key} className="group relative flex h-full flex-1 flex-col justify-end" title={`${t.label}: total ${rupiah(total)} · perjalanan ${rupiah(t.variable)} · perawatan ${rupiah(t.maint)} · tetap ${rupiah(t.fixed)}`}>
                  {trend.rows.length <= 10 && <span className="mb-1 text-center text-[11px] tabular-nums text-slate-600">{juta(total).replace("Rp ", "")}</span>}
                  <div className="flex flex-col gap-[2px]" style={{ height: `${(total / trendMax) * 85}%` }}>
                    <div className="rounded-t" style={{ flexGrow: t.fixed, background: C3 }} />
                    <div style={{ flexGrow: t.maint, background: C2 }} />
                    <div style={{ flexGrow: t.variable, background: C1 }} />
                  </div>
                </div>
              );
            })}
          </div>
          <div className={`mt-1 flex ${trend.rows.length > 10 ? "gap-1" : "gap-3"}`}>
            {trend.rows.map((t) => (
              <span key={t.key} className="flex-1 truncate text-center text-[11px] text-slate-500">{t.label}{t.running ? "*" : ""}</span>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-500">Per {trend.unit} dalam periode terpilih{trend.rows.some((r) => r.running) ? "; * masih berjalan" : ""}. Arahkan kursor ke batang untuk rincian.</p>
        </Card>

        <Card title="Detail OPEX">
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

        <Card title="Anggaran vs Current">
          <div className="mb-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
            <div><div className="text-[11px] font-bold uppercase text-slate-500">Anggaran</div><div className="text-lg font-black tabular-nums text-slate-900">{juta(bTot.budget)}</div></div>
            <div><div className="text-[11px] font-bold uppercase text-slate-500">Current</div><div className="text-lg font-black tabular-nums text-slate-900">{juta(bTot.cost)}</div></div>
            <div>
              <div className="text-[11px] font-bold uppercase text-slate-500">{bTot.cost > bTot.budget ? "Over" : "Sisa"}</div>
              <div className={`text-lg font-black tabular-nums ${bTot.cost > bTot.budget ? "text-red-700" : "text-emerald-700"}`}>{juta(Math.abs(bTot.budget - bTot.cost))}</div>
              <div className="text-[11px] text-slate-500">terpakai {Math.round(bPct)}%</div>
            </div>
          </div>
          <div className="space-y-3">
            {[...m.divRows].sort((a, b) => b.pct - a.pct).map((d) => {
              const st = budgetState(d.pct);
              const w = Math.min(d.pct, 150) / 1.5;
              return (
                <div key={d.d.id} title={`Anggaran ${rupiah(d.budget)} · Current ${rupiah(d.cost)}`}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-slate-700"><b>{d.d.code}</b> · {d.d.name}</span>
                    <span className="flex shrink-0 items-center gap-2 tabular-nums text-slate-600">
                      {juta(d.cost)} / {juta(d.budget)}
                      <Badge tone={st.tone}>{Math.round(d.pct)}% · {st.label}</Badge>
                    </span>
                  </div>
                  <div className="relative h-2.5 rounded bg-slate-100">
                    <div className="h-full rounded" style={{ width: `${w}%`, background: d.pct > 100 ? "#e5484d" : d.pct >= 80 ? "#f5a524" : C3 }} />
                    <div className="absolute inset-y-[-3px] w-[2px] bg-slate-500" style={{ left: `${100 / 1.5}%` }} title="Batas anggaran (100%)" />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-slate-500">Garis abu = batas anggaran. Hijau &lt; 80%, kuning 80–100%, merah &gt; 100%. Anggaran bulanan diprorata sesuai jumlah hari periode.</p>
        </Card>

        <Card title="Pemakaian Kendaraan">
          <p className="mb-3 text-sm text-slate-600">
            Seberapa sering tiap kendaraan dipakai, dihitung dari jam dipakai dibanding jam operasional hari kerja. Contoh: 20% berarti rata-rata dipakai ±2 jam dari 10 jam operasional per hari.
          </p>
          <div className="flex h-8 overflow-hidden rounded-lg">
            {utilGroups.map((g) => g.n > 0 && (
              <div key={g.key} className="flex items-center justify-center text-xs font-bold text-white" style={{ width: `${(g.n / utilTotal) * 100}%`, background: g.color }} title={`${g.label}: ${g.n} kendaraan`}>
                {g.n / utilTotal > 0.06 ? g.n : ""}
              </div>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {utilGroups.map((g) => (
              <div key={g.key} className="rounded-lg border border-slate-200 p-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700"><i className="h-2.5 w-2.5 rounded-sm" style={{ background: g.color }} />{g.label}</div>
                <div className="text-xl font-black tabular-nums text-slate-900">{g.n} <span className="text-xs font-normal text-slate-500">unit</span></div>
                <div className="text-[11px] text-slate-500">{g.hint}</div>
              </div>
            ))}
          </div>
          <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
            Paling banyak <b>{m.peak} kendaraan</b> dipakai bersamaan, dari <b>{m.activeVehicles}</b> kendaraan aktif. Dengan cadangan 20%, kebutuhan cukup <b>{Math.ceil(m.peak * 1.2)} unit</b>.
          </div>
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
        <Card title="Driver Working Load">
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
          <Card title="Highest Maintenance">
            <ul className="divide-y divide-slate-100 text-sm">
              {!m.heavyMaint.length && <li className="py-2 text-slate-500">Tidak ada biaya perawatan di periode ini.</li>}
              {m.heavyMaint.map((x) => (
                <li key={x.v.id} className="flex justify-between py-1.5"><span><b>{x.v.plate}</b> <span className="text-xs text-slate-500">{x.v.brand} {x.v.model} · {x.v.year}</span></span><span className="tabular-nums">{rupiah(x.cost)}</span></li>
              ))}
            </ul>
          </Card>
          <Card title="Proses & Layanan">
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
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {m.insights.map((i, k) => {
            const Icon = ICON[i.icon] ?? CheckCircle2;
            const c = tone[i.tone];
            return (
              <div key={k} className={`flex gap-3 rounded-xl border p-4 ${c.card}`}>
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg ${c.icon}`}><Icon className="h-5 w-5" aria-hidden /></span>
                <div className="min-w-0">
                  <div className="text-xs font-bold uppercase tracking-wide text-slate-600">{i.title}</div>
                  <div className={`text-2xl font-black tabular-nums leading-tight ${c.value}`}>{i.value}</div>
                  <p className="mt-1 text-[13px] leading-snug text-slate-700">{i.text}</p>
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-slate-500">Disusun otomatis dari aturan (tanpa AI). Ambang bisa diatur di Master → Setup.</p>
      </Card>
      </section>
    </>
  );
}
