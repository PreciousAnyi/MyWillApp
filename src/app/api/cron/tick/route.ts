import { NextResponse } from "next/server";
import { getEnv } from "@/env";
import { safeEqual } from "@/server/crypto/tokens";
import { runTick } from "@/server/engine/tick";
import { logger } from "@/server/logger";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Runs one engine pass. Called hourly by Supabase pg_cron (see supabase/cron.sql),
 * or manually: curl -X POST -H "Authorization: Bearer $CRON_SECRET" https://.../api/cron/tick
 * GET is accepted too so Vercel Cron can call it as a backup.
 */
async function handle(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${getEnv().CRON_SECRET}`;
  if (!safeEqual(auth, expected)) return new NextResponse("Unauthorized", { status: 401 });
  try {
    const result = await runTick();
    return NextResponse.json({ ok: true, ...result, transitions: result.transitions.length });
  } catch (err) {
    logger.error({ err }, "cron tick failed");
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export const POST = handle;
export const GET = handle;
