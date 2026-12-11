import "server-only";
import { sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { MIGRATION_STATEMENTS } from "./migration-sql";

export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

const g = globalThis as unknown as { __db?: Promise<DB> };

async function create(): Promise<DB> {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const { drizzle } = await import("drizzle-orm/neon-http");
    return drizzle(neon(url), { schema }) as unknown as DB;
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const client = new PGlite(process.env.PGLITE_DIR || "./.pglite");
  return drizzle(client, { schema }) as unknown as DB;
}

export function getDb(): Promise<DB> {
  if (!g.__db) g.__db = create();
  return g.__db;
}

import { SEED_VERSION } from "./version";
let installedCache = false;
export function resetInstalledCache() {
  installedCache = false;
}
export async function isInstalled(db: DB): Promise<boolean> {
  if (installedCache) return true;
  const r = (await db.execute(sql`select to_regclass('mbr.app_meta') as t`)) as unknown;
  const rows = Array.isArray(r) ? r : (r as { rows: { t: string | null }[] }).rows;
  if (!rows?.[0]?.t) return false;
  const ver = await db.select().from(schema.meta).where(sql`key = 'seed_version'`);
  installedCache = ver[0]?.value === SEED_VERSION;
  return installedCache;
}

export async function migrate(db: DB) {
  // idempotent: safe to run again after a partial or concurrent attempt
  for (const s0 of MIGRATION_STATEMENTS) {
    const st = s0
      .replace(/^CREATE SCHEMA "/, 'CREATE SCHEMA IF NOT EXISTS "')
      .replace(/^CREATE TABLE "/, 'CREATE TABLE IF NOT EXISTS "')
      .replace(/^CREATE INDEX "/, 'CREATE INDEX IF NOT EXISTS "')
      .replace(/^CREATE UNIQUE INDEX "/, 'CREATE UNIQUE INDEX IF NOT EXISTS "');
    try {
      await db.execute(sql.raw(st));
    } catch (e) {
      const msg = String((e as { cause?: { message?: string } }).cause?.message || (e as Error).message);
      if (!/already exists/i.test(msg)) throw e;
    }
  }
  // columns added after the first release (tables may already exist)
  for (const st of [
    `ALTER TABLE "mbr"."users" ADD COLUMN IF NOT EXISTS "driver_id" integer`,
    `ALTER TABLE "mbr"."bookings" ADD COLUMN IF NOT EXISTS "cancel_requested_at" timestamp with time zone`,
    `ALTER TABLE "mbr"."bookings" ADD COLUMN IF NOT EXISTS "cancel_request_note" text DEFAULT '' NOT NULL`,
    `ALTER TABLE "mbr"."users" ADD COLUMN IF NOT EXISTS "inactive_reason" text DEFAULT '' NOT NULL`,
    `ALTER TABLE "mbr"."users" ADD COLUMN IF NOT EXISTS "inactive_at" timestamp with time zone`,
    `ALTER TABLE "mbr"."drivers" ADD COLUMN IF NOT EXISTS "work_days" text DEFAULT '1,2,3,4,5,6' NOT NULL`,
    `ALTER TABLE "mbr"."maintenance" ADD COLUMN IF NOT EXISTS "incident_id" integer`,
    `ALTER TABLE "mbr"."bookings" ADD COLUMN IF NOT EXISTS "trip_lead_id" integer`,
    `ALTER TABLE "mbr"."bookings" ADD COLUMN IF NOT EXISTS "cost_allowance" integer DEFAULT 0 NOT NULL`,
  ])
    await db.execute(sql.raw(st));
}

export { schema };
