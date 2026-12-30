import { and, eq, isNull, lte, ne, not, or, sql } from "drizzle-orm";
import { getEnv } from "@/env";
import { getPlan, type Channel } from "@/config/plans";
import { firstName } from "@/lib/format";
import { audit } from "../audit";
import { allowedChannels } from "../billing/limits";
import { checkPayments, endLapsedSubscriptions } from "../billing/subscriptions";
import { getDb } from "../db";
import { profiles, reminderLog, systemHeartbeat, trustees, type Profile } from "../db/schema";
import { createCheckinToken } from "../data/checkins";
import { logger } from "../logger";
import * as templates from "../messaging/templates";
import { followUpReleases, openRelease, undoRelease } from "./release";
import { runDailyCleanup } from "./cleanup";
import { retryable, sendToOwner, sendToTrustee } from "./notify";
import { evaluate, type Decision } from "./stateMachine";

const RETRY_AFTER_MS = 55 * 60 * 1000;

export interface TickResult {
  checked: number;
  actions: number;
  errors: number;
  transitions: Array<{ userId: string; from: string; to: string }>;
}

export async function runTick(opts: { now?: Date; userId?: string } = {}): Promise<TickResult> {
  const now = opts.now ?? new Date();
  const db = getDb();
  const due = await db
    .select()
    .from(profiles)
    .where(
      and(
        ne(profiles.status, "released"),
        or(isNull(profiles.nextReminderAt), lte(profiles.nextReminderAt, now)),
        opts.userId ? eq(profiles.userId, opts.userId) : undefined,
      ),
    );

  const result: TickResult = { checked: due.length, actions: 0, errors: 0, transitions: [] };
  for (const profile of due) {
    try {
      const d = await processProfile(profile, now);
      result.actions += d.actions.length;
      if (d.status !== profile.status) result.transitions.push({ userId: profile.userId, from: profile.status, to: d.status });
    } catch (err) {
      result.errors++;
      logger.error({ err, userId: profile.userId }, "engine: profile failed");
    }
  }

  // Each of these stands alone: one failing must not stop check-ins or the others.
  const extras: Array<[string, () => Promise<unknown>]> = [
    ["release follow-up", () => followUpReleases(now, opts.userId)],
    ["payments", () => checkPayments(now, opts.userId)],
    ["subscriptions", () => endLapsedSubscriptions(now, opts.userId)],
    ["cleanup", () => (opts.userId ? Promise.resolve() : runDailyCleanup())],
  ];
  for (const [name, run] of extras) {
    try {
      await run();
    } catch (err) {
      result.errors++;
      logger.error({ err, step: name }, "engine: step failed");
    }
  }

  await db
    .insert(systemHeartbeat)
    .values({ id: "engine", lastTickAt: new Date(), lastResult: result })
    .onConflictDoUpdate({ target: systemHeartbeat.id, set: { lastTickAt: new Date(), lastResult: result } });

  logger.info({ checked: result.checked, actions: result.actions, errors: result.errors, transitions: result.transitions.length }, "engine tick");
  return result;
}

function appUrl(path: string) {
  return new URL(path, getEnv().APP_URL).toString();
}

function reachableChannels(profile: Profile, wanted: Channel[]): Channel[] {
  return allowedChannels(profile.plan, wanted).filter((c) => c === "email" || Boolean(profile.phone));
}

export async function processProfile(profile: Profile, now: Date): Promise<Decision> {
  const db = getDb();
  const engineProfile = {
    status: profile.status,
    lastCheckinAt: profile.lastCheckinAt,
    createdAt: profile.createdAt,
    intervalDays: profile.checkinIntervalDays,
    graceDays: profile.graceDays,
    pausedUntil: profile.pausedUntil,
  };
  const probe = evaluate(engineProfile, [], now);
  const sentRows = await db
    .select({ stage: reminderLog.stage, cycleDueAt: reminderLog.cycleDueAt })
    .from(reminderLog)
    .where(and(eq(reminderLog.userId, profile.userId), eq(reminderLog.cycleDueAt, probe.cycleDueAt), not(retryable())));
  const decision = evaluate(engineProfile, sentRows, now);

  const ownerName = firstName(profile.fullName) || "there";
  const plan = getPlan(profile.plan);
  const smsAllowed = plan.channels.includes("sms");
  const ctxFor = (stage: string) => ({ userId: profile.userId, stage, cycleDueAt: decision.cycleDueAt });

  const checkinRender = (kind: "reminder" | "warning") => async (channel: Channel) => {
    const token = await createCheckinToken(profile.userId, channel, now);
    const args = { name: ownerName, checkinUrl: appUrl(`/checkin/${token}`), graceEndsAt: decision.graceEndsAt };
    return kind === "reminder" ? templates.ownerReminder(args) : templates.ownerWarning(args);
  };

  let failed = false;
  const track = (outcomes: Array<{ status: string }>) => {
    if (outcomes.some((o) => o.status === "failed")) failed = true;
  };

  for (const action of decision.actions) {
    if (action.type === "remind_owner") {
      track(await sendToOwner(profile, reachableChannels(profile, profile.channels as Channel[]), checkinRender("reminder"), ctxFor(action.stage)));
    } else if (action.type === "warn_owner") {
      track(await sendToOwner(profile, reachableChannels(profile, plan.channels), checkinRender("warning"), ctxFor(action.stage)));
    } else if (action.type === "notify_trustees_unreachable") {
      const people = await db.select().from(trustees).where(eq(trustees.userId, profile.userId));
      for (const t of people) {
        track(
          await sendToTrustee(
            t,
            smsAllowed,
            templates.trusteeUnreachable({ trusteeName: firstName(t.fullName), ownerName: profile.fullName || "Someone close to you" }),
            ctxFor(action.stage),
          ),
        );
      }
    } else if (action.type === "release") {
      await openRelease(profile, now, ctxFor("release"));
    }
  }

  const statusChanged = decision.status !== profile.status;
  const retryAt = new Date(now.getTime() + RETRY_AFTER_MS);
  const nextReminderAt = failed && decision.nextEventAt && decision.nextEventAt > retryAt ? retryAt : decision.nextEventAt;
  // Only if nothing changed meanwhile: a check-in made while this ran always wins.
  const updated = await db
    .update(profiles)
    .set({
      status: decision.status,
      nextReminderAt,
      releasedAt: decision.status === "released" ? (profile.releasedAt ?? now) : profile.releasedAt,
    })
    .where(
      and(
        eq(profiles.userId, profile.userId),
        eq(profiles.status, profile.status),
        sql`date_trunc('milliseconds', ${profiles.lastCheckinAt}) is not distinct from ${profile.lastCheckinAt?.toISOString() ?? null}::timestamptz`,
        sql`date_trunc('milliseconds', ${profiles.pausedUntil}) is not distinct from ${profile.pausedUntil?.toISOString() ?? null}::timestamptz`,
      ),
    )
    .returning({ id: profiles.id });
  if (updated.length === 0) {
    if (decision.status === "released") await undoRelease(profile.userId, now);
    return { ...decision, status: profile.status };
  }
  if (statusChanged) {
    await audit("system", `status:${decision.status}`, `user:${profile.userId}`, { from: profile.status });
  }
  return decision;
}
