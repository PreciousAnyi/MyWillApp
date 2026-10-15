/**
 * DEV ONLY. Time travel for one user: moves their timeline back one day at a time and
 * runs the engine after each day, so you can watch the whole escalation locally with
 * console messaging.
 *
 *   npm run simulate -- <userId> <days>
 *   e.g. npm run simulate -- 5d3c...  125     (90-day interval + 30-day grace + a few days)
 *
 * "Moving back" shifts last_checkin_at AND every engine timestamp for that user
 * (reminder log, link expiries) so the engine sees a consistent history.
 */
import "./load-env";
import { sql } from "drizzle-orm";
import { getDb } from "../src/server/db";
import { runTick } from "../src/server/engine/tick";

process.env.MESSAGING_MODE = "console";

async function shiftBack(userId: string, days: number) {
  const db = getDb();
  const iv = sql`make_interval(days => ${days})`;
  await db.execute(sql`update profiles set last_checkin_at = coalesce(last_checkin_at, created_at) - ${iv}, created_at = created_at - ${iv}, next_reminder_at = null where user_id = ${userId}`);
  await db.execute(sql`update reminder_log set cycle_due_at = cycle_due_at - ${iv}, sent_at = sent_at - ${iv}, created_at = created_at - ${iv} where user_id = ${userId}`);
  await db.execute(sql`update checkin_tokens set expires_at = expires_at - ${iv}, created_at = created_at - ${iv} where user_id = ${userId}`);
  await db.execute(sql`update trustees set access_token_expires_at = access_token_expires_at - ${iv} where user_id = ${userId} and access_token_expires_at is not null`);
  await db.execute(sql`update release_requests set created_at = created_at - ${iv} where user_id = ${userId}`);
}

async function main() {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production") throw new Error("Refusing to simulate in production.");
  const [userId, daysArg] = process.argv.slice(2);
  const days = Number(daysArg);
  if (!userId || !Number.isInteger(days) || days < 1 || days > 400) {
    console.error("Usage: npm run simulate -- <userId> <days 1-400>");
    process.exit(1);
  }
  console.log(`Fast-forwarding ${days} days for ${userId}...\n`);
  for (let d = 1; d <= days; d++) {
    await shiftBack(userId, 1);
    const r = await runTick({ userId });
    for (const t of r.transitions) console.log(`>>> day +${d}: ${t.from} -> ${t.to}`);
    if (r.errors) console.log(`!!! day +${d}: ${r.errors} error(s), see logs`);
  }
  const rows = await getDb().execute(
    sql`select stage, channel, recipient, status from reminder_log where user_id = ${userId} order by created_at`,
  );
  const list = (Array.isArray(rows) ? rows : (rows as { rows: unknown[] }).rows) as Array<Record<string, string>>;
  console.log("\nreminder_log for this user:");
  for (const r of list) console.log(`  ${r.stage!.padEnd(18)} ${r.channel!.padEnd(9)} ${r.recipient!.slice(0, 20).padEnd(21)} ${r.status}`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
