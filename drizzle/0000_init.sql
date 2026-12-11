CREATE SCHEMA "mbr";
--> statement-breakpoint
CREATE TABLE "mbr"."approval_matrix" (
	"id" serial PRIMARY KEY NOT NULL,
	"division_id" integer NOT NULL,
	"level" integer NOT NULL,
	"approver_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mbr"."approvals" (
	"id" serial PRIMARY KEY NOT NULL,
	"booking_id" integer NOT NULL,
	"level" integer NOT NULL,
	"approver_id" integer NOT NULL,
	"decision" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mbr"."bookings" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"requester_id" integer NOT NULL,
	"division_id" integer NOT NULL,
	"passengers" integer DEFAULT 1 NOT NULL,
	"drive_mode" text DEFAULT 'with_driver' NOT NULL,
	"travel_type" text DEFAULT 'round_trip' NOT NULL,
	"destination" text NOT NULL,
	"purpose" text NOT NULL,
	"estimate_km" integer DEFAULT 0 NOT NULL,
	"start_at" timestamp with time zone NOT NULL,
	"end_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"current_level" integer DEFAULT 1 NOT NULL,
	"vehicle_id" integer,
	"driver_id" integer,
	"voucher_id" integer,
	"assigned_by_id" integer,
	"assigned_at" timestamp with time zone,
	"assign_note" text DEFAULT '' NOT NULL,
	"cancel_reason" text DEFAULT '' NOT NULL,
	"trip_lead_id" integer,
	"cost_allowance" integer DEFAULT 0 NOT NULL,
	"cancel_requested_at" timestamp with time zone,
	"cancel_request_note" text DEFAULT '' NOT NULL,
	"rating_driver" integer,
	"rating_ga" integer,
	"rating_note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mbr"."divisions" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"cost_center" text NOT NULL,
	"monthly_budget" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mbr"."driver_leaves" (
	"id" serial PRIMARY KEY NOT NULL,
	"driver_id" integer NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"reason" text DEFAULT 'Cuti' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mbr"."drivers" (
	"id" serial PRIMARY KEY NOT NULL,
	"emp_no" text NOT NULL,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"license_no" text NOT NULL,
	"license_type" text DEFAULT 'A' NOT NULL,
	"license_expiry" date,
	"shift" text DEFAULT 'pagi' NOT NULL,
	"work_days" text DEFAULT '1,2,3,4,5,6' NOT NULL,
	"pool" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mbr"."handovers" (
	"id" serial PRIMARY KEY NOT NULL,
	"booking_id" integer NOT NULL,
	"type" text NOT NULL,
	"odometer" integer NOT NULL,
	"fuel_level" integer NOT NULL,
	"condition" text DEFAULT 'Baik' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"photo" text,
	"confirmed_by_id" integer NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mbr"."incidents" (
	"id" serial PRIMARY KEY NOT NULL,
	"vehicle_id" integer NOT NULL,
	"booking_id" integer,
	"reported_by_id" integer NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"type" text NOT NULL,
	"severity" text DEFAULT 'ringan' NOT NULL,
	"description" text NOT NULL,
	"photo" text,
	"repair_cost" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"resolved_note" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mbr"."maintenance" (
	"id" serial PRIMARY KEY NOT NULL,
	"vehicle_id" integer NOT NULL,
	"type" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"cost" integer DEFAULT 0 NOT NULL,
	"odometer" integer,
	"vendor" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'scheduled' NOT NULL,
	"incident_id" integer
);
--> statement-breakpoint
CREATE TABLE "mbr"."app_meta" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mbr"."notifications" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"title" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"link" text DEFAULT '/' NOT NULL,
	"read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mbr"."settings" (
	"id" integer PRIMARY KEY NOT NULL,
	"data" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mbr"."trip_costs" (
	"id" serial PRIMARY KEY NOT NULL,
	"booking_id" integer NOT NULL,
	"fuel" integer DEFAULT 0 NOT NULL,
	"fuel_liters" real DEFAULT 0 NOT NULL,
	"toll" integer DEFAULT 0 NOT NULL,
	"parking" integer DEFAULT 0 NOT NULL,
	"other" integer DEFAULT 0 NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"submitted_by_id" integer NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_by_id" integer,
	"reviewed_at" timestamp with time zone,
	"review_note" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mbr"."users" (
	"id" serial PRIMARY KEY NOT NULL,
	"emp_no" text NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"password_hash" text NOT NULL,
	"roles" jsonb DEFAULT '["pemohon"]'::jsonb NOT NULL,
	"division_id" integer,
	"position" text DEFAULT 'Staf' NOT NULL,
	"license_no" text DEFAULT '' NOT NULL,
	"self_drive_allowed" boolean DEFAULT false NOT NULL,
	"driver_id" integer,
	"active" boolean DEFAULT true NOT NULL,
	"inactive_reason" text DEFAULT '' NOT NULL,
	"inactive_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "mbr"."vehicles" (
	"id" serial PRIMARY KEY NOT NULL,
	"category" text DEFAULT 'kendaraan' NOT NULL,
	"plate" text NOT NULL,
	"brand" text NOT NULL,
	"model" text NOT NULL,
	"type" text NOT NULL,
	"seats" integer NOT NULL,
	"color" text NOT NULL,
	"year" integer NOT NULL,
	"transmission" text DEFAULT 'M/T' NOT NULL,
	"chassis_no" text NOT NULL,
	"engine_no" text NOT NULL,
	"bpkb_no" text NOT NULL,
	"pool" text NOT NULL,
	"odometer" integer DEFAULT 0 NOT NULL,
	"ref_km_per_liter" real DEFAULT 11 NOT NULL,
	"monthly_fixed_cost" integer DEFAULT 0 NOT NULL,
	"tax_due" date,
	"tax5_due" date,
	"kir_due" date,
	"service_due_date" date,
	"service_due_km" integer,
	"qr_token" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"notes" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mbr"."vouchers" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"amount" integer NOT NULL,
	"valid_from" date NOT NULL,
	"valid_to" date NOT NULL,
	"booking_id" integer,
	"used_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "approvals_booking_idx" ON "mbr"."approvals" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "bookings_status_idx" ON "mbr"."bookings" USING btree ("status");--> statement-breakpoint
CREATE INDEX "bookings_vehicle_idx" ON "mbr"."bookings" USING btree ("vehicle_id");--> statement-breakpoint
CREATE INDEX "bookings_requester_idx" ON "mbr"."bookings" USING btree ("requester_id");--> statement-breakpoint
CREATE INDEX "bookings_start_idx" ON "mbr"."bookings" USING btree ("start_at");--> statement-breakpoint
CREATE INDEX "handovers_booking_idx" ON "mbr"."handovers" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "notifications_user_idx" ON "mbr"."notifications" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "trip_costs_booking_idx" ON "mbr"."trip_costs" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "users_division_idx" ON "mbr"."users" USING btree ("division_id");