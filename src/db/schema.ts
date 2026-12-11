import {
  pgSchema,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  date,
  jsonb,
  real,
  index,
} from "drizzle-orm/pg-core";

/** Own schema so we never collide with tables other tools (e.g. Neon Auth) create in public */
export const mbr = pgSchema("mbr");

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const divisions = mbr.table("divisions", {
  id: serial("id").primaryKey(),
  code: text("code").notNull(),
  name: text("name").notNull(),
  costCenter: text("cost_center").notNull(),
  monthlyBudget: integer("monthly_budget").notNull().default(0),
  active: boolean("active").notNull().default(true),
});

// roles: pemohon (User), leader, admin_ga (Admin GA = super user), driver
export const users = mbr.table(
  "users",
  {
    id: serial("id").primaryKey(),
    empNo: text("emp_no").notNull(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    phone: text("phone").notNull().default(""),
    passwordHash: text("password_hash").notNull(),
    roles: jsonb("roles").$type<string[]>().notNull().default(["pemohon"]),
    divisionId: integer("division_id"),
    position: text("position").notNull().default("Staf"),
    licenseNo: text("license_no").notNull().default(""),
    selfDriveAllowed: boolean("self_drive_allowed").notNull().default(false),
    driverId: integer("driver_id"),
    active: boolean("active").notNull().default(true),
    inactiveReason: text("inactive_reason").notNull().default(""),
    inactiveAt: ts("inactive_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("users_division_idx").on(t.divisionId)]
);

export const vehicles = mbr.table("vehicles", {
  id: serial("id").primaryKey(),
  category: text("category").notNull().default("kendaraan"),
  plate: text("plate").notNull(),
  brand: text("brand").notNull(),
  model: text("model").notNull(),
  type: text("type").notNull(), // MPV, SUV, Sedan, Pikap, Minibus, Hatchback
  seats: integer("seats").notNull(),
  color: text("color").notNull(),
  year: integer("year").notNull(),
  transmission: text("transmission").notNull().default("M/T"),
  chassisNo: text("chassis_no").notNull(),
  engineNo: text("engine_no").notNull(),
  bpkbNo: text("bpkb_no").notNull(),
  pool: text("pool").notNull(),
  odometer: integer("odometer").notNull().default(0),
  refKmPerLiter: real("ref_km_per_liter").notNull().default(11),
  monthlyFixedCost: integer("monthly_fixed_cost").notNull().default(0),
  taxDue: date("tax_due", { mode: "string" }),
  tax5Due: date("tax5_due", { mode: "string" }),
  kirDue: date("kir_due", { mode: "string" }),
  serviceDueDate: date("service_due_date", { mode: "string" }),
  serviceDueKm: integer("service_due_km"),
  qrToken: text("qr_token").notNull(),
  active: boolean("active").notNull().default(true),
  notes: text("notes").notNull().default(""),
});

export const drivers = mbr.table("drivers", {
  id: serial("id").primaryKey(),
  empNo: text("emp_no").notNull(),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  licenseNo: text("license_no").notNull(),
  licenseType: text("license_type").notNull().default("A"),
  licenseExpiry: date("license_expiry", { mode: "string" }),
  shift: text("shift").notNull().default("pagi"), // pagi 06-15, siang 11-20, penuh 06-20
  workDays: text("work_days").notNull().default("1,2,3,4,5,6"), // 0=Minggu … 6=Sabtu
  pool: text("pool").notNull(),
  active: boolean("active").notNull().default(true),
});

export const driverLeaves = mbr.table("driver_leaves", {
  id: serial("id").primaryKey(),
  driverId: integer("driver_id").notNull(),
  startDate: date("start_date", { mode: "string" }).notNull(),
  endDate: date("end_date", { mode: "string" }).notNull(),
  reason: text("reason").notNull().default("Cuti"),
});

// status: pending, revise, rejected, approved, assigned, in_use, returned, cancelled
export const bookings = mbr.table(
  "bookings",
  {
    id: serial("id").primaryKey(),
    code: text("code").notNull(),
    requesterId: integer("requester_id").notNull(),
    divisionId: integer("division_id").notNull(),
    passengers: integer("passengers").notNull().default(1),
    driveMode: text("drive_mode").notNull().default("with_driver"),
    travelType: text("travel_type").notNull().default("round_trip"),
    destination: text("destination").notNull(),
    purpose: text("purpose").notNull(),
    estimateKm: integer("estimate_km").notNull().default(0),
    startAt: ts("start_at").notNull(),
    endAt: ts("end_at").notNull(),
    status: text("status").notNull().default("pending"),
    currentLevel: integer("current_level").notNull().default(1),
    vehicleId: integer("vehicle_id"),
    driverId: integer("driver_id"),
    voucherId: integer("voucher_id"),
    assignedById: integer("assigned_by_id"),
    assignedAt: ts("assigned_at"),
    assignNote: text("assign_note").notNull().default(""),
    cancelReason: text("cancel_reason").notNull().default(""),
    tripLeadId: integer("trip_lead_id"), // carpool: bookings sharing one vehicle point to the lead booking (lead points to itself)
    costAllowance: integer("cost_allowance").notNull().default(0), // toll/parking/other budget approved together with the trip
    cancelRequestedAt: ts("cancel_requested_at"),
    cancelRequestNote: text("cancel_request_note").notNull().default(""),
    ratingDriver: integer("rating_driver"),
    ratingGa: integer("rating_ga"),
    ratingNote: text("rating_note").notNull().default(""),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("bookings_status_idx").on(t.status),
    index("bookings_vehicle_idx").on(t.vehicleId),
    index("bookings_requester_idx").on(t.requesterId),
    index("bookings_start_idx").on(t.startAt),
  ]
);

export const approvals = mbr.table(
  "approvals",
  {
    id: serial("id").primaryKey(),
    bookingId: integer("booking_id").notNull(),
    level: integer("level").notNull(),
    approverId: integer("approver_id").notNull(),
    decision: text("decision").notNull(), // approved, rejected, revise
    note: text("note").notNull().default(""),
    decidedAt: ts("decided_at").notNull().defaultNow(),
  },
  (t) => [index("approvals_booking_idx").on(t.bookingId)]
);

// level -> approver per division
export const approvalMatrix = mbr.table("approval_matrix", {
  id: serial("id").primaryKey(),
  divisionId: integer("division_id").notNull(),
  level: integer("level").notNull(),
  approverId: integer("approver_id").notNull(),
});

export const handovers = mbr.table(
  "handovers",
  {
    id: serial("id").primaryKey(),
    bookingId: integer("booking_id").notNull(),
    type: text("type").notNull(), // checkout, checkin
    odometer: integer("odometer").notNull(),
    fuelLevel: integer("fuel_level").notNull(), // 0-8
    condition: text("condition").notNull().default("Baik"),
    note: text("note").notNull().default(""),
    photo: text("photo"),
    confirmedById: integer("confirmed_by_id").notNull(),
    at: ts("at").notNull().defaultNow(),
  },
  (t) => [index("handovers_booking_idx").on(t.bookingId)]
);

export const tripCosts = mbr.table(
  "trip_costs",
  {
    id: serial("id").primaryKey(),
    bookingId: integer("booking_id").notNull(),
    fuel: integer("fuel").notNull().default(0),
    fuelLiters: real("fuel_liters").notNull().default(0),
    toll: integer("toll").notNull().default(0),
    parking: integer("parking").notNull().default(0),
    other: integer("other").notNull().default(0),
    note: text("note").notNull().default(""),
    status: text("status").notNull().default("pending"), // pending, approved, rejected
    submittedById: integer("submitted_by_id").notNull(),
    submittedAt: ts("submitted_at").notNull().defaultNow(),
    reviewedById: integer("reviewed_by_id"),
    reviewedAt: ts("reviewed_at"),
    reviewNote: text("review_note").notNull().default(""),
  },
  (t) => [index("trip_costs_booking_idx").on(t.bookingId)]
);

export const vouchers = mbr.table("vouchers", {
  id: serial("id").primaryKey(),
  code: text("code").notNull(),
  amount: integer("amount").notNull(),
  validFrom: date("valid_from", { mode: "string" }).notNull(),
  validTo: date("valid_to", { mode: "string" }).notNull(),
  bookingId: integer("booking_id"),
  usedAt: ts("used_at"),
});

export const incidents = mbr.table("incidents", {
  id: serial("id").primaryKey(),
  vehicleId: integer("vehicle_id").notNull(),
  bookingId: integer("booking_id"),
  reportedById: integer("reported_by_id").notNull(),
  occurredAt: ts("occurred_at").notNull(),
  type: text("type").notNull(), // kerusakan, kecelakaan, kehilangan, lainnya
  severity: text("severity").notNull().default("ringan"),
  description: text("description").notNull(),
  photo: text("photo"),
  repairCost: integer("repair_cost").notNull().default(0),
  status: text("status").notNull().default("open"), // open, resolved
  resolvedNote: text("resolved_note").notNull().default(""),
});

export const maintenance = mbr.table("maintenance", {
  id: serial("id").primaryKey(),
  vehicleId: integer("vehicle_id").notNull(),
  type: text("type").notNull(), // servis, perbaikan, pajak, kir, ban
  startDate: date("start_date", { mode: "string" }).notNull(),
  endDate: date("end_date", { mode: "string" }).notNull(),
  cost: integer("cost").notNull().default(0),
  odometer: integer("odometer"),
  vendor: text("vendor").notNull().default(""),
  note: text("note").notNull().default(""),
  status: text("status").notNull().default("scheduled"), // scheduled, in_progress, done
  incidentId: integer("incident_id"), // repair work that comes from an incident report
});

export const notifications = mbr.table(
  "notifications",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    link: text("link").notNull().default("/"),
    read: boolean("read").notNull().default(false),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("notifications_user_idx").on(t.userId)]
);

export const settings = mbr.table("settings", {
  id: integer("id").primaryKey(),
  data: jsonb("data").$type<Record<string, unknown>>().notNull(),
});

export const meta = mbr.table("app_meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
