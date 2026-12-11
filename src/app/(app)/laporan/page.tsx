import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { buildReport } from "@/lib/reports";
import { monthLabel, shiftMonth } from "@/lib/analytics";
import { PageHeader, Table, td, btn } from "@/components/ui";
import { jktDate } from "@/lib/format";

export const metadata = { title: "Laporan" };
const TYPES = [["kendaraan", "Per kendaraan"], ["divisi", "Per divisi"], ["driver", "Per driver"], ["booking", "Daftar booking"]];

export default async function Reports({ searchParams }: { searchParams: Promise<{ type?: string; bulan?: string }> }) {
  const sp = await searchParams;
  await requireRole("manajemen", "admin_ga", "super_admin");
  const cur = jktDate().slice(0, 7);
  const ym = /^\d{4}-\d{2}$/.test(sp.bulan || "") ? sp.bulan! : cur;
  const type = TYPES.some(([k]) => k === sp.type) ? sp.type! : "kendaraan";
  const r = await buildReport(type, ym);
  const fmt = (v: string | number) => (typeof v === "number" ? v.toLocaleString("id-ID") : v);
  return (
    <>
      <PageHeader
        title="Laporan"
        subtitle={`${r.title} · ${monthLabel(ym)} · ${r.rows.length} baris`}
        actions={<a href={`/api/export?type=${type}&bulan=${ym}`} className={btn.primary}>Unduh CSV</a>}
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 border-b border-slate-200">
          {TYPES.map(([k, l]) => (
            <Link key={k} href={`/laporan?type=${k}&bulan=${ym}`} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${type === k ? "border-teal-700 text-teal-800" : "border-transparent text-slate-500"}`}>{l}</Link>
          ))}
        </div>
        <div className="flex gap-1 text-sm">
          <Link className={btn.small} href={`/laporan?type=${type}&bulan=${shiftMonth(ym, -1)}`}>‹ {monthLabel(shiftMonth(ym, -1))}</Link>
          {ym < cur && <Link className={btn.small} href={`/laporan?type=${type}&bulan=${shiftMonth(ym, 1)}`}>{monthLabel(shiftMonth(ym, 1))} ›</Link>}
        </div>
      </div>
      <Table head={r.head} empty={!r.rows.length}>
        {r.rows.slice(0, 300).map((row, i) => (
          <tr key={i}>{row.map((c, j) => <td key={j} className={`${td} ${typeof c === "number" ? "text-right tabular-nums" : ""}`}>{fmt(c)}</td>)}</tr>
        ))}
      </Table>
      {r.rows.length > 300 && <p className="mt-2 text-xs text-slate-500">Menampilkan 300 baris pertama. Unduh CSV untuk data lengkap.</p>}
    </>
  );
}
