import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

import { DEFAULT_SETTINGS, type AppSettings } from "./settings-defaults";
export { DEFAULT_SETTINGS, type AppSettings };

export async function getSettings(): Promise<AppSettings> {
  const db = await getDb();
  const rows = await db.select().from(schema.settings).where(eq(schema.settings.id, 1));
  return { ...DEFAULT_SETTINGS, ...((rows[0]?.data as Partial<AppSettings>) || {}) };
}

export async function saveSettings(s: AppSettings) {
  const db = await getDb();
  await db
    .insert(schema.settings)
    .values({ id: 1, data: s })
    .onConflictDoUpdate({ target: schema.settings.id, set: { data: s } });
}
