import "server-only";
import { eq, and, gte, lt } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { getSettings } from "./settings";
import { managementInsights } from "./analytics";
import { fmtDateTime, STATUS_LABEL, fromJkt, addDays } from "./format";

export type Report = { title: string; head: string[]; rows: (string | number)[][] };

export async function buildReport(type: string, range: { from: string; to: string }): Promise<Report> {
  const settings = await getSettings();
  if (type === "booking") {
    const db = await getDb();
    const from = fromJkt(range.from), to = fromJkt(addDays(range.to, 1));
    const rows = await db
      .select({ b: s.bookings, name: s.users.name, div: s.divisions.code, plate: s.vehicles.plate, driver: s.drivers.name })
      .from(s.bookings)
      .innerJoin(s.users, eq(s.users.id, s.bookings.requesterId))
      .innerJoin(s.divisions, eq(s.divisions.id, s.bookings.divisionId))
      .leftJoin(s.vehicles, eq(s.vehicles.id, s.bookings.vehicleId))
      .leftJoin(s.drivers, eq(s.drivers.id, s.bookings.driverId))
      .where(and(gte(s.bookings.startAt, from), lt(s.bookings.startAt, to)))
      .orderBy(s.bookings.startAt);
    return {
      title: "Daftar booking",
      head: ["Kode", "Pemohon", "Divisi", "Tujuan", "Berangkat", "Kembali", "Penumpang", "Kendaraan", "Driver", "Status"],
      rows: rows.map(({ b, name, div, plate, driver }) => [b.code, name, div, b.destination, fmtDateTime(b.startAt), fmtDateTime(b.endAt), b.passengers, plate || "", driver || "", STATUS_LABEL[b.status] || b.status]),
    };
  }
  const m = await managementInsights(range, settings);
  if (type === "divisi")
    return {
      title: "Biaya per divisi",
      head: ["Kode", "Divisi", "Cost center", "Perjalanan", "Km", "Biaya perjalanan (Rp)", "Anggaran (Rp)", "Realisasi (%)"],
      rows: m.divRows.map((d) => [d.d.code, d.d.name, d.d.costCenter, d.trips, d.km, d.cost, d.budget, Math.round(d.pct)]),
    };
  if (type === "driver")
    return {
      title: "Beban kerja driver",
      head: ["Driver", "No. pegawai", "Shift", "Perjalanan", "Jam bertugas"],
      rows: [...m.dUtil].sort((a, b) => b.hours - a.hours).map((x) => [x.d.name, x.d.empNo, x.d.shift, x.trips, Math.round(x.hours)]),
    };
  return {
    title: "Pemakaian per kendaraan",
    head: ["Plat", "Kendaraan", "Tahun", "Perjalanan", "Jam terpakai", "Utilisasi (%)", "Km", "Liter BBM", "Km/L", "Biaya perjalanan (Rp)", "Biaya tetap/bln (Rp)"],
    rows: [...m.util].sort((a, b) => a.pct - b.pct).map((x) => [x.v.plate, `${x.v.brand} ${x.v.model}`, x.v.year, x.trips, Math.round(x.hours), Number(x.pct.toFixed(1)), x.km, Number(x.liters.toFixed(1)), x.liters ? Number((x.km / x.liters).toFixed(1)) : "", x.cost, x.v.monthlyFixedCost]),
  };
}
