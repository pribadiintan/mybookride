export const TZ = "Asia/Jakarta";

const dtf = new Intl.DateTimeFormat("id-ID", {
  timeZone: TZ,
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const df = new Intl.DateTimeFormat("id-ID", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric" });
const tf = new Intl.DateTimeFormat("id-ID", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });

export const fmtDateTime = (d: Date | string | null | undefined) => (d ? dtf.format(new Date(d)) : "-");
export const fmtDate = (d: Date | string | null | undefined) =>
  d ? df.format(typeof d === "string" && d.length === 10 ? new Date(d + "T12:00:00+07:00") : new Date(d)) : "-";
export const fmtTime = (d: Date | string) => tf.format(new Date(d));
export const rupiah = (n: number) => "Rp " + Math.round(n || 0).toLocaleString("id-ID");
export const num = (n: number, digits = 0) =>
  (n || 0).toLocaleString("id-ID", { maximumFractionDigits: digits, minimumFractionDigits: 0 });

/** YYYY-MM-DD in Jakarta */
export function jktDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
/** hour (0-23) in Jakarta */
export function jktHour(d: Date): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).format(d)) % 24;
}
/** Build a Date from Jakarta local date + time */
export function fromJkt(date: string, time = "00:00"): Date {
  return new Date(`${date}T${time}:00+07:00`);
}
export function addDays(date: string, n: number): string {
  const d = fromJkt(date, "12:00");
  d.setUTCDate(d.getUTCDate() + n);
  return jktDate(d);
}
export function daysBetween(a: string, b: string): number {
  return Math.round((fromJkt(b, "12:00").getTime() - fromJkt(a, "12:00").getTime()) / 86400000);
}
export function toLocalInput(d: Date): string {
  return `${jktDate(d)}T${new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(d)}`;
}

export function maskPhone(p: string) {
  if (!p) return "-";
  return p.slice(0, 4) + "••••" + p.slice(-2);
}
export function maskId(p: string) {
  if (!p) return "-";
  return p.slice(0, 3) + "•••••" + p.slice(-2);
}

export const STATUS_LABEL: Record<string, string> = {
  wait_tl: "Waiting for Approval TL",
  wait_ga: "Waiting for Approval GA",
  approved_u: "Approved",
  rejected_u: "Rejected",
  pending: "Waiting for Approval TL",
  revise: "Perlu revisi",
  rejected: "Rejected",
  approved: "Waiting for Approval GA",
  assigned: "Belum diambil",
  in_use: "Sedang jalan",
  overdue: "Terlambat kembali",
  returned: "Selesai",
  cancelled: "Dibatalkan GA",
};
export const STATUS_TONE: Record<string, string> = {
  wait_tl: "amber",
  wait_ga: "sky",
  approved_u: "emerald",
  rejected_u: "red",
  pending: "amber",
  revise: "orange",
  rejected: "red",
  approved: "sky",
  assigned: "indigo",
  in_use: "emerald",
  overdue: "red",
  returned: "slate",
  cancelled: "slate",
};
export const TRAVEL_LABEL: Record<string, string> = {
  one_way: "Sekali Jalan",
  round_trip: "Pulang Pergi",
  group: "Perjalanan grup",
};
export const DRIVE_LABEL: Record<string, string> = { with_driver: "Dengan driver", self_drive: "Setir sendiri" };
export const ROLE_LABEL: Record<string, string> = {
  pemohon: "User",
  leader: "Leader",
  admin_ga: "Admin GA",
  driver: "Driver",
};
export const roleName = (roles: string[]) =>
  roles.includes("admin_ga") ? "Admin GA" : roles.includes("leader") ? "Leader" : roles.includes("driver") ? "Driver" : "User";

/** The 4 statuses User & Leader see. Operational detail (on the road, late, done) is for Admin GA and drivers. */
export function userStatus(status: string): "wait_tl" | "wait_ga" | "approved_u" | "rejected_u" {
  if (status === "pending" || status === "revise") return "wait_tl";
  if (status === "approved") return "wait_ga";
  if (status === "rejected" || status === "cancelled") return "rejected_u";
  return "approved_u";
}
export const USER_STATUS_SETS: Record<string, string[]> = {
  wait_tl: ["pending", "revise"],
  wait_ga: ["approved"],
  approved_u: ["assigned", "in_use", "returned"],
  rejected_u: ["rejected", "cancelled"],
};
export const SHIFT_LABEL: Record<string, string> = {
  pagi: "Pagi (06.00–15.00)",
  siang: "Siang (11.00–20.00)",
  penuh: "Penuh (06.00–20.00)",
};
export const SHIFT_HOURS: Record<string, [number, number]> = { pagi: [6, 15], siang: [11, 20], penuh: [6, 20] };
export const FUEL_LABEL = (n: number) => `${Math.round((n / 8) * 100)}%`;

/** Single primary role chosen on the Employee form, mapped to the roles array. */
export const EMP_ROLES = [
  { key: "pemohon", label: "User (Maker)", roles: ["pemohon"] },
  { key: "leader", label: "TL / Leader (Checker)", roles: ["pemohon", "leader"] },
  { key: "admin_ga", label: "Admin GA", roles: ["pemohon", "admin_ga"] },
  { key: "driver", label: "Driver", roles: ["driver"] },
] as const;
export const primaryRole = (roles: string[]) =>
  roles.includes("admin_ga") ? "admin_ga" : roles.includes("leader") ? "leader" : roles.includes("driver") && !roles.includes("pemohon") ? "driver" : "pemohon";
export const empRoleLabel = (roles: string[]) => EMP_ROLES.find((r) => r.key === primaryRole(roles))!.label;
export const INACTIVE_REASONS = ["Resign", "Pensiun", "Mutasi", "Cuti panjang", "Lainnya"];
