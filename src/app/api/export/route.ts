import { getUser, hasRole } from "@/lib/auth";
import { buildReport } from "@/lib/reports";
import { jktDate } from "@/lib/format";

export async function GET(req: Request) {
  const user = await getUser();
  if (!user || !hasRole(user, "manajemen", "admin_ga", "super_admin")) return new Response("Tidak diizinkan", { status: 403 });
  const url = new URL(req.url);
  const type = url.searchParams.get("type") || "kendaraan";
  const ym = url.searchParams.get("bulan") || jktDate().slice(0, 7);
  const r = await buildReport(type, ym);
  const esc = (v: string | number) => {
    const t = String(v);
    return /[",;\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const csv = "﻿" + [r.head, ...r.rows].map((row) => row.map(esc).join(",")).join("\n");
  return new Response(csv, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="mybookride-${type}-${ym}.csv"` },
  });
}
