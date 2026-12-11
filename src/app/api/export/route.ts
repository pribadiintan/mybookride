import { getUser, hasRole } from "@/lib/auth";
import { buildReport } from "@/lib/reports";
import { jktDate } from "@/lib/format";

export async function GET(req: Request) {
  const user = await getUser();
  if (!user || !hasRole(user, "admin_ga")) return new Response("Tidak diizinkan", { status: 403 });
  const url = new URL(req.url);
  const type = url.searchParams.get("type") || "kendaraan";
  const today = jktDate();
  const ok = (d: string | null) => !!d && /^\d{4}-\d{2}-\d{2}$/.test(d);
  const from = ok(url.searchParams.get("dari")) ? url.searchParams.get("dari")! : today.slice(0, 8) + "01";
  const to = ok(url.searchParams.get("sampai")) ? url.searchParams.get("sampai")! : today;
  const r = await buildReport(type, { from, to });
  const esc = (v: string | number) => {
    const t = String(v);
    return /[",;\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const csv = "﻿" + [r.head, ...r.rows].map((row) => row.map(esc).join(",")).join("\n");
  return new Response(csv, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="remala-book-ride-${type}-${from}_sd_${to}.csv"` },
  });
}
