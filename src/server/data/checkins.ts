import { and, desc, eq, gt, inArray, isNull } from "drizzle-orm";
import { getPlan } from "@/config/plans";
import { DAY_MS, firstName } from "@/lib/format";
import { audit } from "../audit";
import { generateToken, hashToken, looksLikeToken } from "../crypto/tokens";
import { getDb } from "../db";
import { checkins, checkinTokens, profiles, releaseRequests, trustees } from "../db/schema";
import { sendToTrustee } from "../engine/notify";
import { cycleTimes } from "../engine/stateMachine";
import * as templates from "../messaging/templates";
import { getProfile } from "./profiles";

export type CheckinSource = "app" | "email_link" | "sms_link" | "whatsapp_link";
export const CHECKIN_TOKEN_TTL_DAYS = 14;

/**
 * "I'm okay". Resets the timer and cancels ANY escalation in progress:
 * pending release requests are cancelled, trustee release links are revoked,
 * and trustees who were alerted are told the owner is fine.
 */
export async function recordCheckin(userId: string, source: CheckinSource, now = new Date()) {
  const db = getDb();
  const profile = await getProfile(userId);
  if (!profile) throw new Error("Profile missing");
  const previousStatus = profile.status;
  const { cycleDueAt } = cycleTimes({ ...profile, lastCheckinAt: now, intervalDays: profile.checkinIntervalDays });

  const cancelled = await db.transaction(async (tx) => {
    await tx.insert(checkins).values({ userId, source, createdAt: now });
    await tx
      .update(profiles)
      .set({ lastCheckinAt: now, status: "active", nextReminderAt: cycleDueAt, releasedAt: null })
      .where(eq(profiles.userId, userId));
    const rr = await tx
      .update(releaseRequests)
      .set({ status: "cancelled", decidedAt: now, reviewerNote: "Owner checked in" })
      .where(and(eq(releaseRequests.userId, userId), inArray(releaseRequests.status, ["pending"])))
      .returning({ id: releaseRequests.id });
    // Revoke every outstanding release link.
    await tx
      .update(trustees)
      .set({ accessTokenHash: null, accessTokenExpiresAt: null })
      .where(eq(trustees.userId, userId));
    return rr.length;
  });

  await audit(`user:${userId}`, "checkin", `user:${userId}`, { source, previousStatus, cancelledRequests: cancelled });

  if (previousStatus === "warning" || previousStatus === "released") {
    const people = await db.select().from(trustees).where(eq(trustees.userId, userId));
    const smsAllowed = getPlan(profile.plan).channels.includes("sms");
    const ownerName = profile.fullName || "Your loved one";
    await Promise.all(
      people.map((t) =>
        sendToTrustee(t, smsAllowed, templates.ownerCheckedIn({ trusteeName: firstName(t.fullName), ownerName }), null),
      ),
    );
  }
  return { nextDueAt: cycleDueAt, previousStatus };
}

export async function listCheckins(userId: string, limit = 20) {
  return getDb()
    .select({ id: checkins.id, source: checkins.source, createdAt: checkins.createdAt })
    .from(checkins)
    .where(eq(checkins.userId, userId))
    .orderBy(desc(checkins.createdAt))
    .limit(limit);
}

export async function createCheckinToken(userId: string, channel: string, now = new Date()): Promise<string> {
  const token = generateToken();
  await getDb()
    .insert(checkinTokens)
    .values({
      userId,
      channel,
      tokenHash: hashToken(token),
      expiresAt: new Date(now.getTime() + CHECKIN_TOKEN_TTL_DAYS * DAY_MS),
    });
  return token;
}

/**
 * Atomically marks a check-in link used. Returns the owner's id only if the token
 * exists, is unused and unexpired. A second use returns null.
 */
export async function consumeCheckinToken(token: string, now = new Date()): Promise<{ userId: string; channel: string } | null> {
  if (!looksLikeToken(token)) return null;
  const rows = await getDb()
    .update(checkinTokens)
    .set({ usedAt: now })
    .where(and(eq(checkinTokens.tokenHash, hashToken(token)), isNull(checkinTokens.usedAt), gt(checkinTokens.expiresAt, now)))
    .returning({ userId: checkinTokens.userId, channel: checkinTokens.channel });
  return rows[0] ?? null;
}

export function sourceForChannel(channel: string): CheckinSource {
  if (channel === "sms") return "sms_link";
  if (channel === "whatsapp") return "whatsapp_link";
  return "email_link";
}
