import Link from "next/link";
import { asc, ilike, or, and, eq, sql } from "drizzle-orm";
import { requireRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { getSettings } from "@/lib/settings";
import { docFlags } from "@/lib/domain";
import { PageHeader, Table, td, Badge, btn, input, Pager } from "@/components/ui";
import { num, rupiah } from "@/lib/format";

export const metadata = { title: "Master kendaraan" };

export default async function Vehicles({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; status?: string }> }) {
  const sp = await searchParams;
  await requireRole("admin_ga");
  const db = await getDb();
  const settings = await getSettings();
  const per = 25;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = sp.q?.trim();
  const cond = and(
    q ? or(ilike(s.vehicles.plate, `%${q}%`), ilike(s.vehicles.model, `%${q}%`), ilike(s.vehicles.brand, `%${q}%`)) : undefined,
    sp.status === "nonaktif" ? eq(s.vehicles.active, false) : sp.status === "aktif" ? eq(s.vehicles.active, true) : undefined
  );
  const [rows, [{ c }]] = await Promise.all([
    db.select().from(s.vehicles).where(cond).orderBy(asc(s.vehicles.plate)).limit(per).offset((page - 1) * per),
    db.select({ c: sql<number>`count(*)::int` }).from(s.vehicles).where(cond),
  ]);
  return (
    <>
      <PageHeader title="Kendaraan" subtitle={`${c} kendaraan. Nomor rangka, mesin, dan BPKB hanya terlihat oleh Admin GA.`} actions={<><Link href={`/master/kendaraan/qr?page=${page}${q ? `&q=${q}` : ""}`} className={btn.secondary}>Cetak QR halaman ini</Link><Link href="/master/kendaraan/baru" className={btn.primary}>+ Tambah</Link></>} />
      <form className="mb-3 flex max-w-xl gap-2">
        <input name="q" defaultValue={q} placeholder="Cari plat / merek / model" className={input} />
        <select name="status" defaultValue={sp.status || ""} className={`${input} w-36!`}><option value="">Semua</option><option value="aktif">Aktif</option><option value="nonaktif">Nonaktif</option></select>
        <button className={btn.secondary}>Cari</button>
      </form>
      <Table head={["Plat", "Kendaraan", "Tahun", "No. rangka / mesin", "Odometer", "Biaya tetap/bln", "Dokumen", "Status"]} empty={!rows.length}>
        {rows.map((v) => {
          const f = docFlags(v, settings.docReminderDays).filter((x) => x.state !== "ok");
          return (
            <tr key={v.id} className="hover:bg-slate-50">
              <td className={td}><Link className="font-medium text-brand-700 hover:underline" href={`/master/kendaraan/${v.id}`}>{v.plate}</Link></td>
              <td className={td}>{v.brand} {v.model}<div className="text-xs text-slate-500">{v.type} · {v.seats} kursi · {v.color}</div></td>
              <td className={td}>{v.year}</td>
              <td className={`${td} text-xs`}>{v.chassisNo}<br />{v.engineNo}</td>
              <td className={td}>{num(v.odometer)} km</td>
              <td className={td}>{rupiah(v.monthlyFixedCost)}</td>
              <td className={td}><div className="flex flex-wrap gap-1">{f.length ? f.map((x) => <Badge key={x.key} tone={x.state === "expired" ? "red" : "amber"}>{x.label.split(" (")[0]}</Badge>) : <Badge tone="emerald">OK</Badge>}</div></td>
              <td className={td}><Badge tone={v.active ? "emerald" : "slate"}>{v.active ? "Aktif" : "Nonaktif"}</Badge></td>
            </tr>
          );
        })}
      </Table>
      <Pager page={page} pages={Math.ceil(c / per)} base={`/master/kendaraan?${new URLSearchParams({ ...(q ? { q } : {}), ...(sp.status ? { status: sp.status } : {}) })}`} />
    </>
  );
}
