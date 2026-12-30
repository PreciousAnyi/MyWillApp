/** Asking someone whether they're willing to be a trusted person. Optional, and only when the owner taps "Ask them". */
import { and, eq, gt } from "drizzle-orm";
import { getEnv } from "@/env";
import { getPlan } from "@/config/plans";
import { DAY_MS, firstName } from "@/lib/format";
import { audit } from "../audit";
import { generateToken, hashToken, looksLikeToken } from "../crypto/tokens";
import { getDb } from "../db";
import { profiles, trustees, type Profile } from "../db/schema";
import { sendToTrustee } from "../engine/notify";
import { NotFoundError, UserFacingError } from "../errors";
import { logger } from "../logger";
import { getMessaging, withRetry } from "../messaging";
import * as templates from "../messaging/templates";
import { rateLimit } from "../ratelimit";
import { isUuid } from "./files";

export const INVITE_TTL_DAYS = 30;

export interface InviteView {
  trusteeName: string;
  relationship: string;
  role: "beneficiary" | "verifier" | "both";
  ownerName: string;
  status: "invited" | "accepted" | "declined";
}

export async function inviteTrustee(owner: Profile, trusteeId: string, now = new Date()) {
  const db = getDb();
  const person = isUuid(trusteeId)
    ? await db.query.trustees.findFirst({ where: and(eq(trustees.id, trusteeId), eq(trustees.userId, owner.userId)) })
    : undefined;
  if (!person) throw new NotFoundError("That person");
  if (person.inviteStatus === "accepted") throw new UserFacingError(`${person.fullName} has already said yes.`);
  const allowed = (await rateLimit(`invite:${trusteeId}`, 3, 24 * 60 * 60)).allowed && (await rateLimit(`invite:owner:${owner.userId}`, 15, 24 * 60 * 60)).allowed;
  if (!allowed) throw new UserFacingError("You've already asked them today. Please try again tomorrow.");

  const token = generateToken();
  await db
    .update(trustees)
    .set({ inviteStatus: "invited", inviteTokenHash: hashToken(token), inviteExpiresAt: new Date(now.getTime() + INVITE_TTL_DAYS * DAY_MS), invitedAt: now, inviteRespondedAt: null })
    .where(eq(trustees.id, person.id));
  const outcomes = await sendToTrustee(
    person,
    getPlan(owner.plan).channels.includes("sms"),
    templates.trusteeInvite({
      trusteeName: firstName(person.fullName),
      ownerName: owner.fullName || owner.email,
      inviteUrl: new URL(`/invite/${token}`, getEnv().APP_URL).toString(),
    }),
    null,
  );
  if (!outcomes.some((o) => o.status === "sent")) {
    await db.update(trustees).set({ inviteStatus: "none", inviteTokenHash: null, inviteExpiresAt: null, invitedAt: null }).where(eq(trustees.id, person.id));
    throw new UserFacingError("We couldn't send the message. Please check their email address and try again.");
  }
  await audit(`user:${owner.userId}`, "trustee:invited", `user:${owner.userId}`);
  return person.fullName;
}

async function find(token: string, now: Date) {
  if (!looksLikeToken(token)) return null;
  const [row] = await getDb()
    .select({ trustee: trustees, owner: profiles })
    .from(trustees)
    .innerJoin(profiles, eq(profiles.userId, trustees.userId))
    .where(and(eq(trustees.inviteTokenHash, hashToken(token)), gt(trustees.inviteExpiresAt, now)))
    .limit(1);
  return row ?? null;
}

export async function getInvite(token: string, now = new Date()): Promise<InviteView | null> {
  const row = await find(token, now);
  if (!row || row.trustee.inviteStatus === "none") return null;
  const { trustee, owner } = row;
  return { trusteeName: trustee.fullName, relationship: trustee.relationship, role: trustee.role, ownerName: owner.fullName || "Someone close to you", status: trustee.inviteStatus as InviteView["status"] };
}

export async function answerInvite(token: string, accepted: boolean, ip: string | null, now = new Date()): Promise<boolean> {
  const row = await find(token, now);
  if (!row || row.trustee.inviteStatus === "none") return false;
  const { trustee, owner } = row;
  const status = accepted ? "accepted" : "declined";
  if (trustee.inviteStatus === status) return true;
  await getDb().update(trustees).set({ inviteStatus: status, inviteRespondedAt: now }).where(eq(trustees.id, trustee.id));
  await audit(`trustee:${trustee.id}`, `trustee:${status}`, `user:${owner.userId}`, {}, ip);
  const msg = templates.inviteAnswered({
    name: firstName(owner.fullName) || "there",
    trusteeName: trustee.fullName,
    accepted,
    url: new URL("/app/trustees", getEnv().APP_URL).toString(),
  });
  const r = await withRetry(() => getMessaging().email.sendEmail({ to: owner.email, subject: msg.subject, text: msg.text, html: msg.html }));
  if (r.error) logger.warn({ userId: owner.userId }, "invite answer email failed");
  return true;
}
