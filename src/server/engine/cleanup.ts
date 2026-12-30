import { eq, sql } from "drizzle-orm";
import { getDb } from "../db";
import { systemHeartbeat } from "../db/schema";

const DAY = 24 * 60 * 60 * 1000;

/** Once a day: drop used-up rate-limit counters and long-expired check-in links. */
export async function runDailyCleanup() {
  const db = getDb();
  const [last] = await db.select().from(systemHeartbeat).where(eq(systemHeartbeat.id, "cleanup"));
  if (last && Date.now() - last.lastTickAt.getTime() < DAY) return;
  await db.execute(sql`delete from rate_limits where window_start < now() - interval '2 days'`);
  await db.execute(sql`delete from checkin_tokens where expires_at < now() - interval '30 days'`);
  await db
    .insert(systemHeartbeat)
    .values({ id: "cleanup", lastTickAt: new Date() })
    .onConflictDoUpdate({ target: systemHeartbeat.id, set: { lastTickAt: new Date() } });
}
