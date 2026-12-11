/* Dummy data generator for Remala Book Ride. All names, plates and numbers are fictional. */
import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import type { DB } from "./index";
import { SEED_VERSION } from "./version";
import * as s from "./schema";
import { DEFAULT_SETTINGS } from "@/lib/settings-defaults";
import { jktDate, addDays, fromJkt } from "@/lib/format";

export const DEMO_PASSWORD = "demo123";

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = ["Adi","Agus","Andi","Anisa","Arif","Ayu","Bagus","Bayu","Budi","Citra","Dewi","Dian","Dimas","Eka","Fajar","Fitri","Gilang","Hana","Hendra","Indah","Irfan","Joko","Kartika","Lestari","Maya","Nanda","Nur","Putri","Rahmat","Rina","Rizki","Sari","Sinta","Teguh","Tika","Wahyu","Wulan","Yoga","Yuni","Zahra","Bima","Cahya","Dodi","Galih","Intan","Lukman","Mega","Nadia","Oki","Prasetyo","Ratna","Satria","Taufik","Utami","Vina","Wisnu","Yudha","Reza","Laras","Kevin"];
const LAST = ["Pratama","Saputra","Wijaya","Santoso","Kurniawan","Hidayat","Lestari","Nugroho","Setiawan","Permata","Halim","Siregar","Nasution","Utomo","Gunawan","Rahayu","Susanto","Wibowo","Firmansyah","Hakim","Kusuma","Maharani","Purnomo","Ramadhan","Syahputra","Tanjung","Anggraini","Fauzi","Hasibuan","Sulistyo"];

const DIVS: [string, string, string, number][] = [
  ["OPS", "Operasi Proyek", "CC-110", 95_000_000],
  ["ENG", "Engineering & Desain", "CC-120", 35_000_000],
  ["FIN", "Keuangan & Akuntansi", "CC-130", 15_000_000],
  ["HC", "Human Capital", "CC-140", 18_000_000],
  ["GA", "General Affair", "CC-150", 25_000_000],
  ["IT", "Teknologi Informasi", "CC-160", 14_000_000],
  ["MKT", "Pemasaran & Tender", "CC-170", 40_000_000],
  ["LEG", "Legal & Sekretaris Perusahaan", "CC-180", 12_000_000],
  ["QHSE", "Mutu, K3 & Lingkungan", "CC-190", 22_000_000],
  ["SCM", "Pengadaan & Logistik", "CC-200", 30_000_000],
];
const DIV_WEIGHT = [6, 2, 1, 1.2, 1.5, 1, 2.5, 0.8, 1.6, 2];

// brand, model, type, seats, kmpl, monthlyFixed, kir
const MODELS: [string, string, string, number, number, number, boolean][] = [
  ["Toyota", "Avanza 1.3 G M/T", "MPV", 7, 12, 4_200_000, false],
  ["Toyota", "Avanza 1.5 G A/T", "MPV", 7, 11, 4_600_000, false],
  ["Toyota", "Kijang Innova 2.4 G A/T", "MPV", 7, 10, 7_500_000, false],
  ["Toyota", "Fortuner 2.4 VRZ A/T", "SUV", 7, 9, 11_000_000, false],
  ["Toyota", "Hilux D-Cab 2.4 M/T", "Pikap", 5, 9, 8_000_000, true],
  ["Daihatsu", "Xenia 1.3 R M/T", "MPV", 7, 12, 4_000_000, false],
  ["Daihatsu", "Gran Max Pick Up 1.5", "Pikap", 2, 10, 3_500_000, true],
  ["Mitsubishi", "Xpander Ultimate A/T", "MPV", 7, 11, 5_200_000, false],
  ["Mitsubishi", "Pajero Sport Dakar A/T", "SUV", 7, 9, 11_500_000, false],
  ["Mitsubishi", "L300 Pick Up", "Pikap", 3, 9, 3_800_000, true],
  ["Honda", "HR-V 1.5 E CVT", "SUV", 5, 13, 6_000_000, false],
  ["Honda", "Brio Satya E CVT", "Hatchback", 5, 16, 3_200_000, false],
  ["Suzuki", "Ertiga GX A/T", "MPV", 7, 12, 4_300_000, false],
  ["Suzuki", "Carry Pick Up", "Pikap", 2, 11, 3_000_000, true],
  ["Isuzu", "Elf NLR Minibus", "Minibus", 16, 8, 9_000_000, true],
  ["Toyota", "Hiace Commuter", "Minibus", 15, 8, 10_500_000, true],
];
const MODEL_WEIGHT = [14, 10, 18, 6, 6, 10, 5, 9, 4, 4, 4, 5, 6, 3, 3, 3];
const COLORS = ["Putih", "Hitam", "Silver", "Abu-abu", "Merah", "Biru Tua"];
const POOLS = ["Pool Kantor Pusat (Jakarta)", "Pool Workshop Cibitung"];

// destination, est km round trip, toll
const DESTS: [string, number, number][] = [
  ["Proyek Tol Cibitung–Cilincing", 70, 60_000],
  ["Proyek Gedung Kuningan", 25, 20_000],
  ["Site Jembatan Karawang", 140, 110_000],
  ["Kementerian PUPR, Kebayoran", 30, 15_000],
  ["Bandara Soekarno-Hatta", 80, 70_000],
  ["Kantor Klien Sudirman", 20, 15_000],
  ["Proyek LRT Bekasi", 60, 45_000],
  ["Pabrik Precast Cikarang", 110, 90_000],
  ["Kawasan Industri Pulogadung", 35, 18_000],
  ["Site Bendungan Bogor", 120, 80_000],
  ["Bandung (Kantor Cabang)", 320, 250_000],
  ["Serang – Proyek Pelabuhan", 190, 150_000],
  ["Depok – Gudang Material", 50, 25_000],
  ["Tangerang – Proyek Apartemen", 70, 50_000],
  ["Hotel Mulia, Senayan (Seminar)", 22, 10_000],
  ["Kantor Pajak Jakarta Selatan", 18, 0],
  ["Bank Mitra – Thamrin", 16, 0],
  ["Pelabuhan Tanjung Priok", 45, 30_000],
];
const PURPOSES = [
  "Inspeksi progres pekerjaan",
  "Rapat koordinasi dengan klien",
  "Pengiriman dokumen tender",
  "Antar tamu dari bandara",
  "Pengecekan material di gudang",
  "Audit K3 lapangan",
  "Survey lokasi proyek baru",
  "Rapat dengan konsultan pengawas",
  "Pengurusan perizinan",
  "Training dan sosialisasi",
  "Serah terima pekerjaan",
  "Kunjungan vendor",
];

export async function seed(db: DB, now = new Date()) {
  const r = rng(20261211);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const between = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const weighted = (w: number[]) => {
    const tot = w.reduce((x, y) => x + y, 0);
    let x = r() * tot;
    for (let i = 0; i < w.length; i++) if ((x -= w[i]) < 0) return i;
    return w.length - 1;
  };
  const today = jktDate(now);
  const hourMs = 3600_000;
  const settings = DEFAULT_SETTINGS;
  const fuelPrice = settings.fuelPricePerLiter;

  // wipe
  for (const t of ["notifications","approvals","handovers","trip_costs","vouchers","incidents","maintenance","bookings","approval_matrix","driver_leaves","drivers","vehicles","users","divisions","settings"]) {
    await db.execute(sql.raw(`delete from mbr.${t}`));
  }
  await db.execute(sql.raw(`delete from mbr.app_meta where key = 'seeded'`));

  // divisions
  const divisions = DIVS.map(([code, name, cc, budget], i) => ({ id: i + 1, code, name, costCenter: cc, monthlyBudget: budget, active: true }));
  await db.insert(s.divisions).values(divisions);

  // users
  const hash = await bcrypt.hash(DEMO_PASSWORD, 8);
  type U = typeof s.users.$inferInsert & { id: number };
  const users: U[] = [];
  const usedNames = new Set<string>();
  const mkName = () => {
    for (;;) {
      const n = `${pick(FIRST)} ${pick(LAST)}`;
      if (!usedNames.has(n)) { usedNames.add(n); return n; }
    }
  };
  const phone = () => "08" + between(11, 59) + String(between(10000000, 99999999));
  const addUser = (o: Partial<U> & { email: string; name: string; divisionId: number; roles: string[] }) => {
    const id = users.length + 1;
    users.push({
      id,
      empNo: "NIK" + String(20000 + id).padStart(6, "0"),
      phone: phone(),
      passwordHash: hash,
      position: "Staf",
      licenseNo: "",
      selfDriveAllowed: false,
      active: true,
      ...o,
    });
    return id;
  };
  const adminGa = [
    addUser({ email: "admin.ga@mybookride.test", name: "Budi Santoso", divisionId: 5, roles: ["pemohon", "admin_ga"], position: "Koordinator Kendaraan (GA)" }),
    addUser({ email: mkEmail("Rina Lestari", 0), name: "Rina Lestari", divisionId: 5, roles: ["pemohon", "admin_ga"], position: "Staf GA Kendaraan" }),
    addUser({ email: mkEmail("Joko Nugroho", 0), name: "Joko Nugroho", divisionId: 5, roles: ["pemohon", "admin_ga"], position: "Staf GA Kendaraan" }),
  ];
  usedNames.add("Budi Santoso"); usedNames.add("Rina Lestari"); usedNames.add("Joko Nugroho");
  const leaders = divisions.map((d) => {
    const name = mkName();
    return addUser({ email: d.id === 1 ? "leader@mybookride.test" : `leader.${d.code.toLowerCase()}@mybookride.test`, name, divisionId: d.id, roles: ["pemohon", "leader"], position: `Kepala Divisi ${d.name}` });
  });
  const demoRequester = addUser({ email: "user@mybookride.test", name: "Rani Pratiwi", divisionId: 1, roles: ["pemohon"], position: "Site Engineer", licenseNo: "SIM-" + between(1000000, 9999999), selfDriveAllowed: true });
  usedNames.add("Rani Pratiwi");
  function mkEmail(name: string, n: number) {
    return `${name.toLowerCase().replace(/[^a-z]+/g, ".")}${n ? n : ""}@mybookride.test`;
  }
  let n = 0;
  while (users.length < 500) {
    const name = mkName();
    const div = weighted(DIV_WEIGHT) + 1;
    const self = r() < 0.18;
    addUser({
      email: mkEmail(name, ++n),
      name,
      divisionId: div,
      roles: ["pemohon"],
      position: pick(["Staf", "Staf", "Staf", "Supervisor", "Site Engineer", "Analis", "Koordinator"]),
      licenseNo: self ? "SIM-" + between(1000000, 9999999) : "",
      selfDriveAllowed: self,
      active: r() > 0.03,
    });
  }
  // inactive employees carry a mandatory reason
  users.forEach((u) => {
    if (u.active === false) {
      u.inactiveReason = pick(["Resign", "Resign", "Pensiun", "Mutasi", "Lainnya: kontrak proyek selesai"]);
      u.inactiveAt = new Date(now.getTime() - between(5, 200) * 24 * hourMs);
    }
  });
  for (let i = 0; i < users.length; i += 200) await db.insert(s.users).values(users.slice(i, i + 200));

  // approval matrix
  const matrix: (typeof s.approvalMatrix.$inferInsert)[] = [];
  divisions.forEach((d, i) => {
    matrix.push({ divisionId: d.id, level: 1, approverId: leaders[i] });
  });
  await db.insert(s.approvalMatrix).values(matrix);

  // drivers
  type Dr = typeof s.drivers.$inferInsert & { id: number };
  const drivers: Dr[] = [];
  for (let i = 1; i <= 30; i++) {
    drivers.push({
      id: i,
      empNo: "DRV-" + String(i).padStart(3, "0"),
      name: mkName(),
      phone: phone(),
      licenseNo: "SIM-" + between(10000000, 99999999),
      licenseType: i % 7 === 0 ? "B1" : "A",
      licenseExpiry: i === 4 ? addDays(today, -12) : i === 9 ? addDays(today, 20) : addDays(today, between(90, 1400)),
      shift: i % 3 === 0 ? "siang" : i % 5 === 0 ? "penuh" : "pagi",
      workDays: i % 4 === 0 ? "1,2,3,4,5" : i % 6 === 0 ? "0,1,2,3,4,5" : "1,2,3,4,5,6",
      pool: i <= 22 ? POOLS[0] : POOLS[1],
      active: ![13, 26, 29].includes(i),
    });
  }
  await db.insert(s.drivers).values(drivers);
  // login accounts for drivers (role Driver); driver@mybookride.test is the demo account
  const driverUsers = drivers.map((d, i) => ({
    id: users.length + 1 + i,
    empNo: d.empNo,
    name: d.name,
    email: i === 0 ? "driver@mybookride.test" : `${d.empNo.toLowerCase()}@mybookride.test`,
    phone: d.phone,
    passwordHash: hash,
    roles: ["driver"],
    divisionId: 5,
    position: "Driver",
    driverId: d.id,
    active: d.active ?? true,
    inactiveReason: d.active === false ? "Resign" : "",
    inactiveAt: d.active === false ? new Date(now.getTime() - between(10, 90) * 24 * hourMs) : null,
  }));
  await db.insert(s.users).values(driverUsers);
  const leaveRows = [
    { driverId: 2, startDate: addDays(today, -1), endDate: addDays(today, 2), reason: "Cuti tahunan" },
    { driverId: 17, startDate: today, endDate: today, reason: "Sakit" },
    { driverId: 8, startDate: addDays(today, 5), endDate: addDays(today, 9), reason: "Cuti tahunan" },
    { driverId: 21, startDate: addDays(today, -20), endDate: addDays(today, -16), reason: "Cuti tahunan" },
  ];
  await db.insert(s.driverLeaves).values(leaveRows);

  // vehicles
  type V = typeof s.vehicles.$inferInsert & { id: number; _w: number; _kmpl: number; _kir: boolean };
  const vehicles: V[] = [];
  const letters = "ABCDEFGHJKLMNPRSTUVWXYZ";
  for (let i = 1; i <= 200; i++) {
    const m = MODELS[weighted(MODEL_WEIGHT)];
    const year = between(2014, 2024);
    const idle = i % 8 === 0; // ~25 rarely used
    const heavy = i % 5 === 1;
    const anomaly = [7, 33, 58, 91, 144].includes(i);
    vehicles.push({
      id: i,
      plate: `B ${between(1000, 9899)} ${letters[between(0, 22)]}${letters[between(0, 22)]}${letters[between(0, 22)]}`,
      brand: m[0],
      model: m[1],
      type: m[2],
      seats: m[3],
      color: pick(COLORS),
      year,
      transmission: m[1].includes("A/T") || m[1].includes("CVT") ? "A/T" : "M/T",
      chassisNo: "MH" + Array.from({ length: 15 }, () => "0123456789ABCDEFGHJKLMNPRSTUVWXYZ"[between(0, 32)]).join(""),
      engineNo: m[0].slice(0, 2).toUpperCase() + between(1000000, 9999999),
      bpkbNo: letters[between(0, 22)] + "-" + between(10000000, 99999999),
      pool: i % 4 === 0 ? POOLS[1] : POOLS[0],
      odometer: (2026 - year) * between(9000, 16000),
      refKmPerLiter: m[4],
      monthlyFixedCost: m[5],
      taxDue: addDays(today, between(40, 330)),
      tax5Due: addDays(today, between(120, 1700)),
      kirDue: m[6] ? addDays(today, between(35, 180)) : null,
      serviceDueDate: addDays(today, between(15, 170)),
      serviceDueKm: null,
      qrToken: "QR" + i.toString(36).toUpperCase() + Math.floor(r() * 1e9).toString(36).toUpperCase(),
      active: !(i % 21 === 0),
      notes: i % 21 === 0 ? "Menunggu proses penjualan / pelepasan aset" : "",
      _w: idle ? 0.08 : heavy ? 2.6 : 1,
      _kmpl: anomaly ? m[4] * 0.6 : m[4] * (0.9 + r() * 0.15),
      _kir: m[6],
    });
  }
  // document edge cases
  [3, 27, 64, 112, 150, 188].forEach((id) => (vehicles[id - 1].taxDue = addDays(today, -between(3, 60))));
  [10, 45, 77, 98, 130, 161, 175, 199].forEach((id) => (vehicles[id - 1].taxDue = addDays(today, between(1, 28))));
  const kirVs = vehicles.filter((v) => v._kir);
  kirVs.slice(0, 3).forEach((v) => (v.kirDue = addDays(today, -between(2, 40))));
  kirVs.slice(3, 6).forEach((v) => (v.kirDue = addDays(today, between(3, 25))));
  vehicles[54].tax5Due = addDays(today, -9);
  [12, 38, 81, 119, 166, 183, 196].forEach((id) => (vehicles[id - 1].serviceDueDate = addDays(today, -between(1, 30))));

  // maintenance (current & scheduled & history)
  type M = typeof s.maintenance.$inferInsert;
  const maint: M[] = [];
  const inShop = [20, 41, 87, 133, 171];
  inShop.forEach((id) => maint.push({ vehicleId: id, type: pick(["servis", "perbaikan"]), startDate: addDays(today, -between(0, 2)), endDate: addDays(today, between(1, 3)), cost: between(15, 60) * 100_000, vendor: pick(["Bengkel Resmi Auto2000", "Bengkel Mitra Jaya", "Dealer Resmi"]), note: "Servis berkala + ganti kampas rem", status: "in_progress" }));
  [6, 59, 102, 141, 158, 192].forEach((id) => {
    const st = addDays(today, between(1, 6));
    maint.push({ vehicleId: id, type: "servis", startDate: st, endDate: addDays(st, 1), cost: between(8, 25) * 100_000, vendor: "Bengkel Resmi Auto2000", note: "Servis berkala terjadwal", status: "scheduled" });
  });

  // bookings
  type B = typeof s.bookings.$inferInsert & { id: number };
  const bookings: B[] = [];
  const approvals: (typeof s.approvals.$inferInsert)[] = [];
  const handovers: (typeof s.handovers.$inferInsert)[] = [];
  const costs: (typeof s.tripCosts.$inferInsert)[] = [];
  const vouchers: (typeof s.vouchers.$inferInsert & { id: number })[] = [];
  const busyV = new Map<number, [number, number][]>();
  const busyD = new Map<number, [number, number][]>();
  const free = (m: Map<number, [number, number][]>, id: number, a: number, b: number) =>
    !(m.get(id) || []).some(([x, y]) => a < y && b > x);
  const occupy = (m: Map<number, [number, number][]>, id: number, a: number, b: number) => {
    if (!m.has(id)) m.set(id, []);
    m.get(id)!.push([a, b]);
  };
  for (const mt of maint) {
    occupy(busyV, mt.vehicleId, fromJkt(mt.startDate, "00:00").getTime(), fromJkt(mt.endDate, "23:59").getTime());
  }
  const odo = new Map(vehicles.map((v) => [v.id, v.odometer as number]));
  const activeVehicles = vehicles.filter((v) => v.active);
  const activeDrivers = drivers.filter((d) => d.active);
  const vW = activeVehicles.map((v) => v._w);
  const requesters = users.filter((u) => u.active && (u.roles ?? []).includes("pemohon") && true);
  let voucherSeq = 0;
  const vCode = () => Array.from({ length: 6 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[between(0, 31)]).join("") + "-" + Array.from({ length: 4 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[between(0, 31)]).join("");
  const newVoucher = (date: string, used: boolean, bookingId?: number, usedAt?: Date) => {
    const id = ++voucherSeq;
    const month = date.slice(0, 7);
    vouchers.push({ id, code: vCode(), amount: pick([200_000, 300_000, 300_000, 500_000]), validFrom: `${month}-01`, validTo: addDays(addDays(`${month}-01`, 32).slice(0, 7) + "-01", -1), bookingId: used ? bookingId : null, usedAt: used ? usedAt : null });
    return id;
  };
  let code = 0;
  const bCode = (d: Date) => `BR-${jktDate(d).replace(/-/g, "").slice(2)}-${String(++code).padStart(4, "0")}`;

  // upcoming trips never go to a vehicle whose tax/KIR is expired (the app blocks those)
  const docsOk = (v: V, a: number) => {
    if (a < now.getTime()) return true;
    const day = jktDate(new Date(a));
    if (maint.some((m) => m.vehicleId === v.id && m.status !== "done" && m.startDate <= day && m.endDate >= day)) return false; // in the workshop
    return (!v.taxDue || v.taxDue >= today) && (!v.tax5Due || v.tax5Due >= today) && (!v.kirDue || v.kirDue >= today);
  };
  const pickVehicle = (a: number, b: number, pax: number) => {
    for (let k = 0; k < 40; k++) {
      const v = activeVehicles[weighted(vW)];
      if ((v.seats as number) >= pax && v.type !== "Pikap" && docsOk(v, a) && free(busyV, v.id, a, b)) return v;
    }
    return activeVehicles.find((v) => (v.seats as number) >= pax && docsOk(v, a) && free(busyV, v.id, a, b));
  };
  const pickDriver = (a: number, b: number, pref?: number) => {
    if (pref && free(busyD, pref, a, b)) return drivers[pref - 1];
    const dowA = new Date(a + 7 * hourMs).getUTCDay();
    const dayA = jktDate(new Date(a));
    const works = (d: Dr) => (d.workDays ?? "1,2,3,4,5,6").split(",").includes(String(dowA)) && !leaveRows.some((l) => l.driverId === d.id && l.startDate <= dayA && l.endDate >= dayA);
    for (let k = 0; k < 30; k++) {
      const d = pick(activeDrivers);
      if (works(d) && free(busyD, d.id, a, b)) return d;
    }
    return activeDrivers.find((d) => works(d) && free(busyD, d.id, a, b)) ?? activeDrivers.find((d) => free(busyD, d.id, a, b));
  };

  const makeBooking = (opts: {
    start: Date; end: Date; status: string; requester?: U; level?: number; createdAt?: Date;
    dest?: [string, number, number]; withHandover?: "out" | "both"; cost?: "approved" | "pending" | "rejected" | "none";
    rated?: boolean; assign?: boolean; driveMode?: string; pax?: number; purpose?: string; driverPref?: number; cancelNote?: string;
    seatsNeeded?: number; joinLead?: B; travelType?: string;
  }) => {
    const u = opts.requester || pick(requesters);
    // a TL/Leader's own booking skips TL approval and goes straight to Admin GA
    const selfTl = (u.roles ?? []).includes("leader");
    if (selfTl && opts.status === "pending") opts = { ...opts, status: "approved" };
    const dest = opts.dest || pick(DESTS);
    const id = bookings.length + 1;
    const a = opts.start.getTime(), b = opts.end.getTime();
    const driveMode = opts.driveMode || (u.selfDriveAllowed && r() < 0.3 ? "self_drive" : "with_driver");
    const pax = opts.pax || weighted([5, 3, 2, 1, 0.5, 0.3, 0.2]) + 1;
    const multi = b - a > 20 * hourMs;
    const createdAt = opts.createdAt || new Date(Math.min(a - between(1, 6) * 24 * hourMs - between(0, 8) * hourMs, now.getTime() - between(20, 60) * hourMs));
    const bk: B = {
      id, code: bCode(createdAt), requesterId: u.id, divisionId: u.divisionId as number, passengers: pax, driveMode,
      travelType: opts.travelType || pick(["round_trip", "round_trip", "round_trip", "one_way"]),
      destination: dest[0], purpose: opts.purpose || pick(PURPOSES), estimateKm: dest[1], startAt: opts.start, endAt: opts.end,
      status: opts.status, currentLevel: opts.level || 1, createdAt, updatedAt: createdAt,
    };
    const needsAssign = opts.assign ?? ["assigned", "in_use", "returned"].includes(opts.status);
    if (needsAssign && opts.joinLead) {
      // carpool member: shares the lead's vehicle & driver
      const L = opts.joinLead;
      bk.vehicleId = L.vehicleId; bk.driverId = L.driverId; bk.assignedById = L.assignedById; bk.assignedAt = L.assignedAt;
      bk.tripLeadId = L.id; L.tripLeadId = L.id;
      bk.assignNote = L.assignNote = "Perjalanan gabungan";
    } else if (needsAssign) {
      const v = pickVehicle(a, b, opts.seatsNeeded ?? pax);
      if (!v) return null;
      // a vehicle still out (in use) stays busy until it is checked in, even past its planned return
      const occEnd = opts.status === "in_use" && b < now.getTime() ? now.getTime() + 48 * hourMs : b;
      occupy(busyV, v.id, a, occEnd);
      bk.vehicleId = v.id;
      if (driveMode === "with_driver") {
        const d = pickDriver(a, b, opts.driverPref);
        if (!d) return null;
        occupy(busyD, d.id, a, occEnd);
        bk.driverId = d.id;
      }
      bk.assignedById = pick(adminGa);
      bk.assignedAt = new Date(Math.min(a - 2 * hourMs, createdAt.getTime() + between(3, 30) * hourMs, now.getTime() - between(1, 5) * hourMs));
      bk.voucherId = newVoucher(jktDate(opts.start), true, id, opts.start);
      bk.costAllowance = Math.ceil((dest[2] + 30_000) / 10_000) * 10_000; // toll + parking budget approved with the trip
    }
    // approvals
    const div = bk.divisionId;
    const lv = (l: number) => matrix.find((x) => x.divisionId === div && x.level === l)!.approverId;
    const appTime = (k: number) => new Date(Math.min(createdAt.getTime() + k * between(1, 10) * hourMs, (bk.assignedAt?.getTime() ?? now.getTime()) - (3 - k) * 30 * 60000));
    if (!selfTl && (["approved", "assigned", "in_use", "returned"].includes(opts.status) || opts.status === "cancelled")) {
      approvals.push({ bookingId: id, level: 1, approverId: lv(1), decision: "approved", note: "", decidedAt: appTime(1) });
    }
    if (["assigned", "in_use", "returned"].includes(opts.status)) {
      approvals.push({ bookingId: id, level: 2, approverId: bk.assignedById || adminGa[0], decision: "approved", note: "", decidedAt: bk.assignedAt || appTime(2) });
    }
    if (opts.status === "rejected") {
      const l = selfTl ? 2 : r() < 0.6 ? 1 : 2;
      if (l === 2 && !selfTl) approvals.push({ bookingId: id, level: 1, approverId: lv(1), decision: "approved", note: "", decidedAt: appTime(1) });
      approvals.push({ bookingId: id, level: l, approverId: l === 1 ? lv(1) : adminGa[0], decision: "rejected", note: pick(["Bisa memakai rapat daring", "Kendaraan untuk keperluan ini tidak dianggarkan", "Gabungkan dengan perjalanan tim lain", "Jadwal bentrok dengan prioritas proyek"]), decidedAt: appTime(l) });
      bk.currentLevel = l;
    }
    if (opts.status === "revise") {
      approvals.push({ bookingId: id, level: 1, approverId: lv(1), decision: "revise", note: pick(["Mohon lengkapi tujuan dan nama klien", "Jumlah penumpang tidak sesuai, mohon diperbaiki", "Jam kembali terlalu malam, mohon disesuaikan"]), decidedAt: appTime(1) });
    }
    if (opts.cancelNote) { bk.cancelRequestedAt = new Date(createdAt.getTime() + 20 * hourMs); bk.cancelRequestNote = opts.cancelNote; }
    if (opts.status === "cancelled") bk.cancelReason = pick(["Rapat dibatalkan klien", "Berangkat bersama tim lain", "Diganti rapat daring"]);
    // handovers & costs
    if (bk.vehicleId && (opts.withHandover || opts.status === "returned" || opts.status === "in_use")) {
      const v = vehicles[bk.vehicleId - 1];
      const startOdo = odo.get(v.id)!;
      const fuelOut = between(4, 8);
      handovers.push({ bookingId: id, type: "checkout", odometer: startOdo, fuelLevel: fuelOut, condition: "Baik", note: "", confirmedById: bk.assignedById!, at: new Date(a + between(-15, 20) * 60000) });
      if (opts.status === "returned") {
        const km = Math.max(5, Math.round(dest[1] * (0.85 + r() * 0.4) * (multi ? 1.6 : 1)));
        odo.set(v.id, startOdo + km);
        const late = r() < 0.12 ? between(30, 180) : between(-40, 15);
        handovers.push({ bookingId: id, type: "checkin", odometer: startOdo + km, fuelLevel: Math.max(1, fuelOut - between(0, 3)), condition: r() < 0.04 ? "Ada lecet ringan" : "Baik", note: "", confirmedById: bk.assignedById!, at: new Date(b + late * 60000) });
        const costMode = opts.cost || "approved";
        if (costMode !== "none") {
          const liters = Math.round((km / v._kmpl) * 10) / 10;
          const fuel = Math.round((liters * fuelPrice) / 1000) * 1000;
          const toll = dest[2] ? Math.round(dest[2] * (multi ? 1.5 : 1) * (0.9 + r() * 0.2) / 500) * 500 : 0;
          const submittedAt = new Date(b + between(2, 30) * hourMs);
          costs.push({
            bookingId: id, fuel, fuelLiters: liters, toll, parking: between(0, 6) * 5000, other: r() < 0.05 ? between(1, 5) * 25000 : 0,
            note: "", status: costMode, submittedById: u.id, submittedAt,
            reviewedById: costMode === "pending" ? null : pick(adminGa), reviewedAt: costMode === "pending" ? null : new Date(submittedAt.getTime() + between(2, 48) * hourMs),
            reviewNote: costMode === "rejected" ? "Struk tol tidak dilampirkan, mohon unggah ulang" : "",
          });
        }
        if (opts.rated ?? (u.id === demoRequester || adminGa.includes(u.id) || leaders.includes(u.id) || r() < 0.88)) {
          bk.ratingDriver = bk.driverId ? weighted([0.2, 0.3, 1, 3, 5]) + 1 : null;
          bk.ratingGa = weighted([0.1, 0.2, 1, 3, 4]) + 1;
          bk.ratingNote = r() < 0.2 ? pick(["Driver tepat waktu", "Mobil bersih", "Penjemputan agak terlambat", "AC kurang dingin"]) : "";
        }
      }
    }
    bookings.push(bk);
    return bk;
  };

  const timeOn = (date: string, h: number, m = 0) => fromJkt(date, `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);

  // history: 120 days
  for (let dOff = -120; dOff <= -1; dOff++) {
    const date = addDays(today, dOff);
    const dow = fromJkt(date, "12:00").getUTCDay();
    const count = dow === 0 || dow === 6 ? between(6, 14) : between(55, 78);
    for (let k = 0; k < count; k++) {
      const startH = between(6, 14);
      const start = timeOn(date, startH, pick([0, 0, 15, 30, 45]));
      const long = r() < 0.05;
      // history trips are finished: multi-day trips may not run past yesterday
      const lastDay = addDays(today, -1);
      const longEnd = addDays(date, between(1, 3));
      const end = long ? timeOn(longEnd > lastDay ? lastDay : longEnd, between(16, 19)) : new Date(start.getTime() + between(2, 9) * hourMs);
      const roll = r();
      const status = roll < 0.05 ? "cancelled" : roll < 0.09 ? "rejected" : "returned";
      const costMode = dOff > -6 ? (r() < 0.45 ? "pending" : r() < 0.2 ? "none" : "approved") : r() < 0.03 ? "rejected" : "approved";
      makeBooking({ start, end, status, cost: status === "returned" ? (costMode as "approved") : undefined });
    }
  }
  // demo requester: a returned booking without rating (to show rating requirement)
  makeBooking({ start: timeOn(addDays(today, -2), 8), end: timeOn(addDays(today, -2), 15), status: "returned", requester: users[demoRequester - 1], dest: DESTS[2], cost: "none", rated: false, driveMode: "with_driver", pax: 3 });

  const nowMs = now.getTime();
  const curH = Math.max(7, Math.min(18, Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", hour12: false }).format(now))));
  // in use now (some overdue)
  for (let k = 0; k < 14; k++) {
    const overdue = k < 5;
    const start = new Date(nowMs - between(2, overdue ? 26 : 5) * hourMs);
    const end = k === 8 ? new Date(nowMs + hourMs) : overdue ? new Date(nowMs - between(1, 18) * hourMs) : new Date(nowMs + between(1, 7) * hourMs);
    makeBooking({ start, end: end > start ? end : new Date(start.getTime() + 2 * hourMs), status: "in_use", requester: k === 6 ? users[demoRequester - 1] : undefined, driverPref: k === 8 ? 1 : undefined, driveMode: k === 8 ? "with_driver" : undefined });
  }
  // assigned upcoming
  for (let k = 0; k < 20; k++) {
    const date = addDays(today, k < 6 ? 0 : between(1, 6));
    const h = k < 6 ? Math.min(20, curH + between(1, 3)) : between(6, 14);
    const start = timeOn(date, h, pick([0, 30]));
    makeBooking({ start, end: new Date(start.getTime() + between(2, 8) * hourMs), status: "assigned", requester: k === 7 ? users[demoRequester - 1] : undefined, driverPref: [0, 1, 6, 8].includes(k) ? 1 : undefined, driveMode: [0, 1, 6, 8].includes(k) ? "with_driver" : undefined, cancelNote: k === 3 || k === 10 ? "Rapat dipindah ke daring" : undefined });
  }
  // demo driver: one trip later today to check out
  {
    const st = new Date(Math.ceil((nowMs + 2 * hourMs) / (30 * 60000)) * 30 * 60000);
    makeBooking({ start: st, end: new Date(st.getTime() + 3 * hourMs), status: "assigned", driverPref: 1, driveMode: "with_driver", dest: DESTS[5], purpose: "Antar tim legal ke kantor klien" });
  }
  // demo user: an approved self-drive trip tomorrow (so the user can try scanning the car QR)
  {
    const st = timeOn(addDays(today, 1), 9);
    makeBooking({ start: st, end: new Date(st.getTime() + 5 * hourMs), status: "assigned", requester: users[demoRequester - 1], driveMode: "self_drive", pax: 2, dest: DESTS[1], purpose: "Rapat progres dengan konsultan pengawas" });
  }
  // approved, waiting assignment (with carpool cluster)
  const carpoolDate = addDays(today, 1);
  const cDest = DESTS[0];
  const opsUsers = requesters.filter((u) => u.divisionId === 1 || u.divisionId === 9);
  [[8, 0], [8, 30], [9, 0]].forEach(([h, m], i) => {
    const start = timeOn(carpoolDate, h, m);
    makeBooking({ start, end: new Date(start.getTime() + 6 * hourMs), status: "approved", dest: cDest, requester: opsUsers[i * 3], pax: i + 1, driveMode: "with_driver", purpose: "Inspeksi progres pekerjaan", travelType: "round_trip", createdAt: new Date(nowMs - between(20, 40) * hourMs) });
  });
  // a carpool trip already assigned the same morning (2 bookings in one 7-seater, seats left), so GA can also "join" it
  {
    const st = timeOn(carpoolDate, 8, 0);
    const lead = makeBooking({ start: st, end: new Date(st.getTime() + 7 * hourMs), status: "assigned", dest: cDest, requester: opsUsers[12], pax: 1, driveMode: "with_driver", purpose: "Rapat koordinasi lapangan", travelType: "round_trip", seatsNeeded: 7 });
    if (lead) makeBooking({ start: new Date(st.getTime() + 30 * 60000), end: new Date(st.getTime() + 7 * hourMs), status: "assigned", dest: cDest, requester: opsUsers[15], pax: 2, driveMode: "with_driver", purpose: "Survei lokasi", travelType: "round_trip", joinLead: lead });
  }
  for (let k = 0; k < 7; k++) {
    const start = timeOn(addDays(today, between(1, 5)), between(6, 13), pick([0, 30]));
    makeBooking({ start, end: new Date(start.getTime() + between(2, 8) * hourMs), status: "approved", createdAt: new Date(nowMs - between(5, 50) * hourMs) });
  }
  // pending level 1 / 2 (some stale)
  for (let k = 0; k < 16; k++) {
    const stale = k < 5;
    const start = timeOn(addDays(today, between(1, 10)), between(6, 14), pick([0, 30]));
    const createdAt = new Date(nowMs - (stale ? between(5, 12) * 24 : between(1, 30)) * hourMs);
    const req = k === 3 ? users[demoRequester - 1] : k < 9 ? requesters.find((u, i) => u.divisionId === 1 && i % 7 === k) : undefined;
    makeBooking({ start, end: new Date(start.getTime() + between(2, 8) * hourMs), status: "pending", level: 1, createdAt, requester: req });
  }
  for (let k = 0; k < 8; k++) {
    const start = timeOn(addDays(today, between(1, 8)), between(6, 14), pick([0, 30]));
    const createdAt = new Date(nowMs - (k < 2 ? between(4, 9) * 24 : between(4, 40)) * hourMs);
    makeBooking({ start, end: new Date(start.getTime() + between(2, 8) * hourMs), status: "approved", createdAt });
  }
  for (let k = 0; k < 4; k++) {
    const start = timeOn(addDays(today, between(2, 7)), between(7, 12));
    makeBooking({ start, end: new Date(start.getTime() + 5 * hourMs), status: "rejected", requester: k === 0 ? users[demoRequester - 1] : undefined, createdAt: new Date(nowMs - between(10, 60) * hourMs) });
  }
  for (let k = 0; k < 4; k++) {
    const start = timeOn(addDays(today, between(1, 7)), between(7, 12));
    makeBooking({ start, end: new Date(start.getTime() + 4 * hourMs), status: k < 2 ? "rejected" : "cancelled", createdAt: new Date(nowMs - between(10, 60) * hourMs) });
  }
  // update vehicle odometers & service km
  vehicles.forEach((v) => {
    v.odometer = odo.get(v.id)!;
    v.serviceDueKm = Math.ceil((v.odometer + between(-800, 9000)) / 1000) * 1000;
  });

  // history maintenance with costs (for OPEX)
  vehicles.forEach((v) => {
    const times = between(0, 3) + (v.year! < 2017 ? 2 : 0);
    for (let k = 0; k < times; k++) {
      const st = addDays(today, -between(5, 118));
      maint.push({ vehicleId: v.id, type: pick(["servis", "servis", "perbaikan", "ban"]), startDate: st, endDate: addDays(st, between(0, 3)), cost: (v.year! < 2017 ? between(15, 80) : between(6, 30)) * 100_000, odometer: null, vendor: pick(["Bengkel Resmi Auto2000", "Bengkel Mitra Jaya", "Dealer Resmi", "Toko Ban Sumber Rejeki"]), note: "", status: "done" });
    }
    if (r() < 0.5) {
      const st = addDays(today, -between(5, 115));
      maint.push({ vehicleId: v.id, type: "pajak", startDate: st, endDate: st, cost: between(25, 70) * 100_000, vendor: "Samsat", note: "Perpanjangan pajak tahunan", status: "done" });
    }
  });

  // vouchers: available & expired unused
  for (let k = 0; k < 140; k++) newVoucher(today, false);
  for (let k = 0; k < 15; k++) newVoucher(addDays(today, 31), false);
  for (let k = 0; k < 90; k++) newVoucher(addDays(today, -between(35, 150)), false);

  // incidents
  const incidents: (typeof s.incidents.$inferInsert)[] = [];
  const returned = bookings.filter((b) => b.status === "returned" && b.vehicleId);
  for (let k = 0; k < 22; k++) {
    const b = pick(returned);
    const open = k < 3;
    incidents.push({
      vehicleId: b.vehicleId!, bookingId: b.id, reportedById: b.requesterId, occurredAt: new Date(b.endAt!.getTime() - between(1, 3) * hourMs),
      type: pick(["kerusakan", "kerusakan", "kecelakaan", "lainnya"]), severity: pick(["ringan", "ringan", "sedang", "berat"]),
      description: pick(["Spion kiri tergores di area parkir proyek", "Ban kempes di jalan tol", "Bumper belakang penyok saat mundur", "Lampu indikator mesin menyala", "Kaca depan retak terkena kerikil", "AC tidak dingin"]),
      repairCost: open ? 0 : between(3, 45) * 100_000, status: open ? "open" : "resolved", resolvedNote: open ? "" : "Sudah diperbaiki di bengkel rekanan",
    });
    // the repair itself is a maintenance record linked to the incident (single source for cost)
    const inc = incidents[incidents.length - 1];
    if (open && k === 0)
      maint.push({ vehicleId: inc.vehicleId, type: "perbaikan", startDate: today, endDate: addDays(today, 2), cost: between(5, 20) * 100_000, odometer: null, vendor: "Bengkel Mitra Jaya", note: `Perbaikan insiden: ${inc.description}`, status: "in_progress", incidentId: incidents.length });
    if (!open) {
      const d = jktDate(new Date(inc.occurredAt!.getTime() + between(1, 3) * 24 * hourMs));
      const dd = d > today ? today : d;
      maint.push({ vehicleId: inc.vehicleId, type: "perbaikan", startDate: dd, endDate: dd, cost: inc.repairCost!, odometer: null, vendor: "Bengkel rekanan", note: `Perbaikan insiden: ${inc.description}`, status: "done", incidentId: incidents.length });
    }
  }

  // insert all
  const chunks = async <T,>(rows: T[], fn: (c: T[]) => Promise<unknown>, size = 400) => {
    for (let i = 0; i < rows.length; i += size) await fn(rows.slice(i, i + size));
  };
  await chunks(vehicles.map(({ _w, _kmpl, _kir, ...v }) => { void _w; void _kmpl; void _kir; return v; }), (c) => db.insert(s.vehicles).values(c));
  await chunks(maint, (c) => db.insert(s.maintenance).values(c));
  await chunks(vouchers, (c) => db.insert(s.vouchers).values(c));
  await chunks(bookings, (c) => db.insert(s.bookings).values(c), 300);
  await chunks(approvals, (c) => db.insert(s.approvals).values(c));
  await chunks(handovers, (c) => db.insert(s.handovers).values(c));
  await chunks(costs, (c) => db.insert(s.tripCosts).values(c));
  await chunks(incidents, (c) => db.insert(s.incidents).values(c));

  // notifications for demo accounts
  const notif: (typeof s.notifications.$inferInsert)[] = [];
  const pendingL1 = bookings.filter((b) => b.status === "pending" && b.currentLevel === 1 && b.divisionId === 1);
  pendingL1.slice(0, 4).forEach((b) => notif.push({ userId: leaders[0], title: "Pengajuan baru menunggu approval Anda", body: `${b.code} • ${b.destination}`, link: `/booking/${b.id}`, createdAt: b.createdAt }));
  bookings.filter((b) => b.status === "approved").slice(0, 4).forEach((b) => notif.push({ userId: adminGa[0], title: "Booking disetujui, menunggu penugasan", body: `${b.code} • ${b.destination}`, link: `/penugasan/${b.id}`, createdAt: b.createdAt }));
  bookings.filter((b) => b.requesterId === demoRequester && b.status === "revise").forEach((b) => notif.push({ userId: demoRequester, title: "Pengajuan Anda perlu direvisi", body: `${b.code} • ${b.destination}`, link: `/booking/${b.id}`, createdAt: b.createdAt }));
  bookings.filter((b) => b.requesterId === demoRequester && b.status === "assigned").forEach((b) => notif.push({ userId: demoRequester, title: "Kendaraan sudah ditugaskan", body: `${b.code} • ${b.destination}`, link: `/booking/${b.id}`, createdAt: b.assignedAt || b.createdAt }));
  if (notif.length) await db.insert(s.notifications).values(notif);

  // sequences
  for (const t of ["divisions", "users", "drivers", "vehicles", "bookings", "vouchers"]) {
    await db.execute(sql.raw(`select setval(pg_get_serial_sequence('mbr.${t}','id'), (select coalesce(max(id),1) from mbr.${t}))`));
  }
  await db.insert(s.settings).values({ id: 1, data: DEFAULT_SETTINGS });
  await db.insert(s.meta).values({ key: "seeded", value: now.toISOString() });
  await db.delete(s.meta).where(sql`key = 'seed_version'`);
  await db.insert(s.meta).values({ key: "seed_version", value: SEED_VERSION });
  return { users: users.length, vehicles: vehicles.length, drivers: drivers.length, bookings: bookings.length };
}
