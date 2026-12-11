import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { sql } from "drizzle-orm";
import * as schema from "../src/db/schema";
import { MIGRATION_STATEMENTS } from "../src/db/migration-sql";
import { seed } from "../src/db/seed";
async function main() {
  const dir = process.argv[2] || "./.pglite";
  const db = drizzle(new PGlite(dir), { schema });
  const r: any = await db.execute(sql`select to_regclass('public.app_meta') as t`);
  if (!r.rows[0].t) for (const s of MIGRATION_STATEMENTS) await db.execute(sql.raw(s));
  const t = Date.now();
  console.log(await seed(db as any), (Date.now() - t) / 1000, "s");
  const c: any = await db.execute(sql`select status, count(*) from bookings group by status`);
  console.log(c.rows);
}
main();
