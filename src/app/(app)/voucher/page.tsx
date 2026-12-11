import { GaTabs } from "@/components/ga-tabs";
import Link from "next/link";
import { and, desc, eq, gte, isNotNull, isNull, lt, lte, ilike, sql } from "drizzle-orm";
import { FilterBar, isDate } from "@/components/filter-bar";
import { requireRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { Table, td, Badge, btn, input, Card, Field, Alert, Pager, Stat } from "@/components/ui";
import { fmtDate, rupiah, jktDate, addDays, fmtDateTime } from "@/lib/format";
import { generateVouchers } from "./actions";

export const metadata = { title: "Voucher BBM" };

export default async function Vouchers({ searchParams }: { searchParams: Promise<{ status?: string; page?: string; ok?: string; err?: string; q?: string; nominal?: string; dari?: string; sampai?: string }> }) {
  const sp = await searchParams;
  await requireRole("admin_ga");
  const db = await getDb();
  const today = jktDate();
  const st = sp.status || "tersedia";
  const stCond =
    st === "terpakai" ? isNotNull(s.vouchers.bookingId) : st === "kedaluwarsa" ? and(isNull(s.vouchers.bookingId), lt(s.vouchers.validTo, today)) : and(isNull(s.vouchers.bookingId), gte(s.vouchers.validTo, today));
  const cond = and(
    stCond,
    sp.q ? ilike(s.vouchers.code, `%${sp.q.trim()}%`) : undefined,
    sp.nominal ? eq(s.vouchers.amount, Number(sp.nominal)) : undefined,
    // validity overlaps the chosen period
    isDate(sp.dari) ? gte(s.vouchers.validTo, sp.dari!) : undefined,
    isDate(sp.sampai) ? lte(s.vouchers.validFrom, sp.sampai!) : undefined
  );
  const fq = Object.fromEntries(Object.entries({ q: sp.q, nominal: sp.nominal, dari: sp.dari, sampai: sp.sampai }).filter(([, v]) => v)) as Record<string, string>;
  const per = 30;
  const page = Math.max(1, Number(sp.page) || 1);
  const [rows, [{ c }], [sum]] = await Promise.all([
    db.select({ v: s.vouchers, code: s.bookings.code, bid: s.bookings.id }).from(s.vouchers).leftJoin(s.bookings, eq(s.bookings.id, s.vouchers.bookingId)).where(cond).orderBy(st === "tersedia" ? s.vouchers.validTo : desc(s.vouchers.validTo)).limit(per).offset((page - 1) * per),
    db.select({ c: sql<number>`count(*)::int` }).from(s.vouchers).where(cond),
    db.select({
      avail: sql<number>`count(*) filter (where booking_id is null and valid_to >= ${today})::int`,
      availAmt: sql<number>`coalesce(sum(amount) filter (where booking_id is null and valid_to >= ${today}),0)::bigint`,
      expired: sql<number>`count(*) filter (where booking_id is null and valid_to < ${today})::int`,
      expiredAmt: sql<number>`coalesce(sum(amount) filter (where booking_id is null and valid_to < ${today}),0)::bigint`,
    }).from(s.vouchers),
  ]);
  return (
    <>
      <GaTabs active="voucher" />
      {sp.ok && <div className="mb-3"><Alert tone="emerald">{sp.ok} voucher dibuat.</Alert></div>}
      {sp.err && <div className="mb-3"><Alert tone="red">Periksa tanggal berlaku.</Alert></div>}
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <Stat label="Tersedia" value={sum.avail} hint={rupiah(Number(sum.availAmt))} tone="emerald" />
        <Stat label="Kedaluwarsa tanpa terpakai" value={sum.expired} hint={`${rupiah(Number(sum.expiredAmt))} nilai hangus. Pertimbangkan pengadaan sesuai kebutuhan.`} tone="red" />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <FilterBar action="/voucher" hidden={{ status: st }} active={Object.keys(fq).length > 0} cols="lg:grid-cols-[1.4fr_1fr_1fr_1fr_auto]">
            <Field label="Kode"><input name="q" defaultValue={sp.q} placeholder="Kode voucher" className={input} /></Field>
            <Field label="Nominal"><select name="nominal" defaultValue={sp.nominal || ""} className={input}><option value="">Semua</option><option value="200000">200.000</option><option value="300000">300.000</option><option value="500000">500.000</option></select></Field>
            <Field label="Berlaku dari"><input type="date" name="dari" defaultValue={sp.dari} className={input} /></Field>
            <Field label="Sampai"><input type="date" name="sampai" defaultValue={sp.sampai} className={input} /></Field>
          </FilterBar>
          <div className="mb-3 flex gap-1 border-b border-slate-200">
            {[["tersedia", "Tersedia"], ["terpakai", "Terpakai"], ["kedaluwarsa", "Kedaluwarsa"]].map(([k, l]) => (
              <Link key={k} href={`/voucher?${new URLSearchParams({ status: k, ...fq })}`} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${st === k ? "border-brand-700 text-brand-800" : "border-transparent text-slate-500"}`}>{l}</Link>
            ))}
          </div>
          <Table head={["Kode", "Nominal", "Berlaku", "Status"]} empty={!rows.length}>
            {rows.map(({ v, code, bid }) => (
              <tr key={v.id}>
                <td className={`${td} font-mono text-xs`}>{v.code}</td>
                <td className={td}>{rupiah(v.amount)}</td>
                <td className={`${td} text-xs`}>{fmtDate(v.validFrom)} – {fmtDate(v.validTo)}</td>
                <td className={td}>{bid ? <Link href={`/booking/${bid}`} className="text-xs text-brand-700 hover:underline">{code} · {fmtDateTime(v.usedAt)}</Link> : v.validTo < today ? <Badge tone="red">Kedaluwarsa</Badge> : <Badge tone="emerald">Tersedia</Badge>}</td>
              </tr>
            ))}
          </Table>
          <Pager page={page} pages={Math.ceil(c / per)} base={`/voucher?${new URLSearchParams({ status: st, ...fq })}`} />
        </div>
        <Card title="Tambah voucher">
          <form action={generateVouchers} className="space-y-3">
            <Field label="Jumlah"><input name="count" type="number" defaultValue={20} min={1} max={200} className={input} /></Field>
            <Field label="Nominal (Rp)"><select name="amount" className={input}><option value="200000">200.000</option><option value="300000">300.000</option><option value="500000">500.000</option></select></Field>
            <Field label="Berlaku dari"><input type="date" name="validFrom" defaultValue={today} className={input} /></Field>
            <Field label="Berlaku sampai"><input type="date" name="validTo" defaultValue={addDays(today, 30)} className={input} /></Field>
            <button className={`${btn.primary} w-full`}>Buat voucher</button>
            <p className="text-xs text-slate-500">Kode dibuat acak (data demo).</p>
          </form>
        </Card>
      </div>
    </>
  );
}
