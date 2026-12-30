/**
 * Opening a release and keeping it alive.
 *
 * The request, the links and the once-per-cycle lock are saved together BEFORE anything is
 * sent. If the server stops or the email provider is down after that, followUpReleases()
 * notices that somebody never got a link and sends them a fresh one on a later tick.
 */
import { and, desc, eq, inArray, like, not } from "drizzle-orm";
import { getEnv } from "@/env";
import { getPlan } from "@/config/plans";
import { DAY_MS, firstName } from "@/lib/format";
import { audit } from "../audit";
import { generateToken, hashToken } from "../crypto/tokens";
import { getDb } from "../db";
import { profiles, releaseRequests, reminderLog, trustees, type Profile, type Trustee } from "../db/schema";
import * as templates from "../messaging/templates";
import { sendToTrustee } from "./notify";
import { cycleTimes } from "./stateMachine";

export const RELEASE_TOKEN_TTL_DAYS = 30;
/** Once approved, families get plenty of time to read and save everything. */
export const APPROVED_TOKEN_TTL_DAYS = 180;
const RENEW_WITHIN_DAYS = 2;
const FOLLOW_UP_FOR_DAYS = 365;

interface Ctx {
  userId: string;
  stage: string;
  cycleDueAt: Date;
}

const expiry = (now: Date, days = RELEASE_TOKEN_TTL_DAYS) => new Date(now.getTime() + days * DAY_MS);

async function sendLink(profile: Profile, t: Trustee, token: string, ctx: Ctx | null) {
  return sendToTrustee(
    t,
    getPlan(profile.plan).channels.includes("sms"),
    templates.trusteeReleaseLink({
      trusteeName: firstName(t.fullName),
      ownerName: profile.fullName || "Someone close to you",
      releaseUrl: new URL(`/release/${token}`, getEnv().APP_URL).toString(),
    }),
    ctx,
  );
}

async function mintLink(t: Trustee, now: Date, days?: number): Promise<string> {
  const token = generateToken();
  await getDb()
    .update(trustees)
    .set({ accessTokenHash: hashToken(token), accessTokenExpiresAt: expiry(now, days) })
    .where(eq(trustees.id, t.id));
  return token;
}

export async function openRelease(profile: Profile, now: Date, ctx: Ctx) {
  const opened = await getDb().transaction(async (tx) => {
    const lock = await tx
      .insert(reminderLog)
      .values({ ...ctx, channel: "system", recipient: "engine", status: "sent", attempts: 1 })
      .onConflictDoNothing()
      .returning({ id: reminderLog.id });
    if (lock.length === 0) return null;
    const people = await tx.select().from(trustees).where(eq(trustees.userId, profile.userId));
    if (people.length > 0) {
      await tx.insert(releaseRequests).values({
        userId: profile.userId,
        status: "pending",
        createdAt: now,
        requiredConfirmations: people.length >= 2 ? 2 : 1,
      });
    }
    const links: Array<{ person: Trustee; token: string }> = [];
    for (const person of people) {
      const token = generateToken();
      await tx
        .update(trustees)
        .set({ accessTokenHash: hashToken(token), accessTokenExpiresAt: expiry(now) })
        .where(eq(trustees.id, person.id));
      links.push({ person, token });
    }
    return links;
  });
  if (!opened) return;
  for (const { person, token } of opened) await sendLink(profile, person, token, ctx);
  await audit("system", "release:links_sent", `user:${profile.userId}`, { trustees: opened.length });
}

/** The owner checked in while their release was being opened: take it all back. */
export async function undoRelease(userId: string, now: Date) {
  const db = getDb();
  await db.update(trustees).set({ accessTokenHash: null, accessTokenExpiresAt: null }).where(eq(trustees.userId, userId));
  await db
    .update(releaseRequests)
    .set({ status: "cancelled", decidedAt: now, reviewerNote: "Owner checked in" })
    .where(and(eq(releaseRequests.userId, userId), eq(releaseRequests.status, "pending")));
  await audit("system", "release:cancelled", `user:${userId}`, { reason: "checked in while opening" });
}

/** Sends a fresh link to anyone who never received one, or whose link is about to run out. At most once a day each. */
export async function followUpReleases(now: Date, userId?: string): Promise<number> {
  const db = getDb();
  const open = await db
    .select({ profile: profiles, openedAt: releaseRequests.createdAt })
    .from(releaseRequests)
    .innerJoin(profiles, eq(profiles.userId, releaseRequests.userId))
    .where(
      and(eq(releaseRequests.status, "pending"), eq(profiles.status, "released"), userId ? eq(profiles.userId, userId) : undefined),
    );
  let sent = 0;
  for (const { profile, openedAt } of open) {
    if (now.getTime() - openedAt.getTime() > FOLLOW_UP_FOR_DAYS * DAY_MS) continue;
    const { cycleDueAt } = cycleTimes({ ...profile, intervalDays: profile.checkinIntervalDays });
    const people = await db.select().from(trustees).where(eq(trustees.userId, profile.userId));
    const log = await db
      .select({ recipient: reminderLog.recipient, status: reminderLog.status })
      .from(reminderLog)
      .where(
        and(
          eq(reminderLog.userId, profile.userId),
          eq(reminderLog.cycleDueAt, cycleDueAt),
          like(reminderLog.stage, "release%"),
          not(like(reminderLog.stage, "release_failed%")),
        ),
      );
    for (const person of people) {
      const reached = log.some((l) => l.recipient === `trustee:${person.id}` && l.status === "sent");
      const runsOut = !person.accessTokenExpiresAt || person.accessTokenExpiresAt.getTime() - now.getTime() <= RENEW_WITHIN_DAYS * DAY_MS;
      if (reached && !runsOut) continue;
      const stage = `release_again_${now.toISOString().slice(0, 10)}`;
      const [already] = await db
        .select({ id: reminderLog.id })
        .from(reminderLog)
        .where(
          and(
            eq(reminderLog.userId, profile.userId),
            eq(reminderLog.cycleDueAt, cycleDueAt),
            eq(reminderLog.stage, stage),
            eq(reminderLog.recipient, `trustee:${person.id}`),
          ),
        )
        .limit(1);
      if (already) continue;
      await sendLink(profile, person, await mintLink(person, now), { userId: profile.userId, stage, cycleDueAt });
      sent++;
    }
  }
  return sent;
}

/** An admin resends everyone's personal link, for example when a family lost the first email. */
export async function resendReleaseLinks(requestId: string, now = new Date()): Promise<number> {
  const db = getDb();
  const [row] = await db
    .select({ profile: profiles, status: releaseRequests.status })
    .from(releaseRequests)
    .innerJoin(profiles, eq(profiles.userId, releaseRequests.userId))
    .where(and(eq(releaseRequests.id, requestId), inArray(releaseRequests.status, ["pending", "approved"]), eq(profiles.status, "released")))
    .orderBy(desc(releaseRequests.createdAt))
    .limit(1);
  if (!row) return 0;
  const people = await db.select().from(trustees).where(eq(trustees.userId, row.profile.userId));
  const days = row.status === "approved" ? APPROVED_TOKEN_TTL_DAYS : undefined;
  let reached = 0;
  for (const person of people) {
    const outcomes = await sendLink(row.profile, person, await mintLink(person, now, days), null);
    if (outcomes.some((o) => o.status === "sent")) reached++;
  }
  return reached;
}
