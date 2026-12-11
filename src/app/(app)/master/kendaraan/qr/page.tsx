import { headers } from "next/headers";
import { asc, ilike, or } from "drizzle-orm";
import QRCode from "qrcode";
import { requireRole } from "@/lib/auth";
import { getDb, schema as s } from "@/db";
import { PrintButton } from "@/components/print-button";

export const metadata = { title: "Cetak QR" };

export default async function QrSheet({ searchParams }: { searchParams: Promise<{ page?: string; q?: string }> }) {
  const sp = await searchParams;
  await requireRole("admin_ga");
  const db = await getDb();
  const per = 25;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = sp.q?.trim();
  const rows = await db.select().from(s.vehicles).where(q ? or(ilike(s.vehicles.plate, `%${q}%`), ilike(s.vehicles.model, `%${q}%`)) : undefined).orderBy(asc(s.vehicles.plate)).limit(per).offset((page - 1) * per);
  const h = await headers();
  const base = `${h.get("x-forwarded-proto") || "https"}://${h.get("host")}`;
  const qrs = await Promise.all(rows.map((v) => QRCode.toDataURL(`${base}/scan/${v.qrToken}`, { margin: 1, width: 160 })));
  return (
    <div>
      <div className="no-print mb-4 flex items-center justify-between"><h1 className="text-xl font-semibold">QR kendaraan · halaman {page}</h1><PrintButton /></div>
      <div className="grid grid-cols-3 gap-4 sm:grid-cols-5">
        {rows.map((v, i) => (
          <div key={v.id} className="break-inside-avoid rounded-lg border border-slate-300 bg-white p-2 text-center">
            <img src={qrs[i]} alt={v.plate} className="mx-auto h-28 w-28" />
            <div className="text-sm font-semibold">{v.plate}</div>
            <div className="text-[10px] text-slate-500">Remala Book Ride · scan untuk serah terima</div>
          </div>
        ))}
      </div>
    </div>
  );
}
