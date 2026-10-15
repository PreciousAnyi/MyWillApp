/**
 * One engine pass over all profiles that may need attention. Safe to run any number
 * of times: decisions come from the pure state machine and every send is claimed in
 * reminder_log under a unique index before it happens.
 */
import { and, eq, isNull, lte, ne, or } from "drizzle-orm";
import { getEnv } from "@/env";
import { getPlan, type Channel } from "@/config/plans";
import { DAY_MS, firstName } from "@/lib/format";
import { audit } from "../audit";
import { allowedChannels } from "../billing/limits";
import { generateToken, hashToken } from "../crypto/tokens";
import { getDb } from "../db";
import { profiles, releaseRequests, reminderLog, systemHeartbeat, trustees, type Profile } from "../db/schema";
import { createCheckinToken } from "../data/checkins";
import { logger } from "../logger";
import * as templates from "../messaging/templates";
import { claim, finish, sendToOwner, sendToTrustee } from "./notify";
import { evaluate, type Decision } from "./stateMachine";

export const RELEASE_TOKEN_TTL_DAYS = 30;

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

/** Channels the owner can be reached on right now, within their plan. */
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
  };
  const probe = evaluate(engineProfile, [], now);
  const sentRows = await db
    .select({ stage: reminderLog.stage, cycleDueAt: reminderLog.cycleDueAt })
    .from(reminderLog)
    .where(and(eq(reminderLog.userId, profile.userId), eq(reminderLog.cycleDueAt, probe.cycleDueAt)));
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

  for (const action of decision.actions) {
    if (action.type === "remind_owner") {
      await sendToOwner(profile, reachableChannels(profile, profile.channels as Channel[]), checkinRender("reminder"), ctxFor(action.stage));
    } else if (action.type === "warn_owner") {
      // Warning stage: every channel the owner has and the plan allows.
      await sendToOwner(profile, reachableChannels(profile, plan.channels), checkinRender("warning"), ctxFor(action.stage));
    } else if (action.type === "notify_trustees_unreachable") {
      const people = await db.select().from(trustees).where(eq(trustees.userId, profile.userId));
      for (const t of people) {
        await sendToTrustee(
          t,
          smsAllowed,
          templates.trusteeUnreachable({ trusteeName: firstName(t.fullName), ownerName: profile.fullName || "Someone close to you" }),
          ctxFor(action.stage),
        );
      }
    } else if (action.type === "release") {
      await release(profile, now, ctxFor("release"), smsAllowed);
    }
  }

  const statusChanged = decision.status !== profile.status;
  await db
    .update(profiles)
    .set({
      status: decision.status,
      nextReminderAt: decision.nextEventAt,
      releasedAt: decision.status === "released" ? (profile.releasedAt ?? now) : profile.releasedAt,
    })
    .where(eq(profiles.userId, profile.userId));
  if (statusChanged) {
    await audit("system", `status:${decision.status}`, `user:${profile.userId}`, { from: profile.status });
  }
  return decision;
}

async function release(profile: Profile, now: Date, ctx: { userId: string; stage: string; cycleDueAt: Date }, smsAllowed: boolean) {
  const db = getDb();
  // Claim the release itself once per cycle, so tokens are never re-minted on a second run.
  const lock = await claim(ctx, "system", "engine");
  if (!lock) return;

  const people = await db.select().from(trustees).where(eq(trustees.userId, profile.userId));
  if (people.length > 0) {
    await db.insert(releaseRequests).values({
      userId: profile.userId,
      status: "pending",
      requiredConfirmations: people.length >= 2 ? 2 : 1,
    });
  }
  for (const t of people) {
    const token = generateToken();
    await db
      .update(trustees)
      .set({ accessTokenHash: hashToken(token), accessTokenExpiresAt: new Date(now.getTime() + RELEASE_TOKEN_TTL_DAYS * DAY_MS) })
      .where(and(eq(trustees.id, t.id), eq(trustees.userId, profile.userId)));
    await sendToTrustee(
      t,
      smsAllowed,
      templates.trusteeReleaseLink({
        trusteeName: firstName(t.fullName),
        ownerName: profile.fullName || "Someone close to you",
        releaseUrl: appUrl(`/release/${token}`),
      }),
      ctx,
    );
  }
  await finish(lock, { status: "sent", attempts: 1 });
  await audit("system", "release:links_sent", `user:${profile.userId}`, { trustees: people.length });
}
