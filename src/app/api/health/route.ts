import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { systemHeartbeat } from "@/server/db/schema";

export const dynamic = "force-dynamic";

const HOUR = 60 * 60 * 1000;
const MAX_TICK_AGE_MS = 3 * HOUR;
const MAX_BACKUP_AGE_MS = 50 * HOUR;

/** `?live=1` only asks "can this container serve requests?", so a late worker never makes the server restart the app. */
export async function GET(req: Request) {
  const liveOnly = new URL(req.url).searchParams.has("live");
  const checks: Record<string, unknown> = {};
  let healthy = true;
  try {
    await getDb().execute(sql`select 1`);
    checks.db = "ok";
    const beats = await getDb().select().from(systemHeartbeat);
    const hb = beats.find((b) => b.id === "engine");
    const age = hb ? Date.now() - hb.lastTickAt.getTime() : null;
    checks.engine = hb ? { lastTickAt: hb.lastTickAt.toISOString(), ageMinutes: Math.round(age! / 60000) } : "never ticked";
    if (!liveOnly && (age === null || age > MAX_TICK_AGE_MS)) healthy = false;
    // Written by deploy/backup.sh. Absent where backups are done another way (or not set up yet).
    for (const [id, label] of [["backup", "backup"], ["backup-copy", "backupCopy"]] as const) {
      const b = beats.find((x) => x.id === id);
      if (!b) continue;
      const backupAge = Date.now() - b.lastTickAt.getTime();
      checks[label] = { ageHours: Math.round(backupAge / HOUR) };
      if (!liveOnly && backupAge > MAX_BACKUP_AGE_MS) healthy = false;
    }
  } catch {
    checks.db = "unreachable";
    healthy = false;
  }
  return NextResponse.json({ status: healthy ? "ok" : "degraded", checks }, { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
