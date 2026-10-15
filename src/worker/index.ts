/**
 * Standalone check-in engine worker: runs a tick on start and then every hour.
 *
 * On Vercel you don't need this: Supabase pg_cron calls POST /api/cron/tick hourly
 * (see supabase/cron.sql). Use this for local development (`npm run worker`) or on
 * a VPS later. Running both is safe: ticks are idempotent.
 */
import "../../scripts/load-env";
import cron from "node-cron";
import { getEnv } from "../env";
import { runTick } from "../server/engine/tick";
import { logger } from "../server/logger";

getEnv(); // fail fast

let running = false;
async function tick() {
  if (running) return; // never overlap
  running = true;
  try {
    await runTick();
  } catch (err) {
    logger.error({ err }, "worker tick failed");
  } finally {
    running = false;
  }
}

logger.info("check-in worker started; ticking hourly");
void tick();
cron.schedule("0 * * * *", tick, { timezone: "Africa/Lagos" });
