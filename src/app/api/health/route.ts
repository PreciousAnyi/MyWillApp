import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/server/db";
import { systemHeartbeat } from "@/server/db/schema";

export const dynamic = "force-dynamic";

const MAX_TICK_AGE_MS = 3 * 60 * 60 * 1000;

/**
 * 200 when the database answers AND the check-in engine has ticked in the last 3 hours.
 * Point a free uptime monitor (UptimeRobot / Better Stack) at this URL.
 */
export async function GET() {
  const checks: Record<string, unknown> = {};
  let healthy = true;
  try {
    await getDb().execute(sql`select 1`);
    checks.db = "ok";
    const [hb] = await getDb().select().from(systemHeartbeat).where(eq(systemHeartbeat.id, "engine"));
    const age = hb ? Date.now() - hb.lastTickAt.getTime() : null;
    checks.engine = hb ? { lastTickAt: hb.lastTickAt.toISOString(), ageMinutes: Math.round(age! / 60000) } : "never ticked";
    if (age === null || age > MAX_TICK_AGE_MS) healthy = false;
  } catch {
    checks.db = "unreachable";
    healthy = false;
  }
  return NextResponse.json({ status: healthy ? "ok" : "degraded", checks }, { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
