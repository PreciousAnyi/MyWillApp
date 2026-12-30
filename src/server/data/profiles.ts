import { eq } from "drizzle-orm";
import type { Channel } from "@/config/plans";
import { allowedChannels } from "../billing/limits";
import { getDb } from "../db";
import { profiles, type Profile } from "../db/schema";
import { cycleTimes } from "../engine/stateMachine";

export async function ensureProfile(input: {
  userId: string;
  email: string;
  fullName: string;
  disclaimerAcceptedAt: string | null;
}): Promise<Profile> {
  const db = getDb();
  const existing = await db.query.profiles.findFirst({ where: eq(profiles.userId, input.userId) });
  if (existing) return existing;
  const now = new Date();
  await db
    .insert(profiles)
    .values({
      userId: input.userId,
      email: input.email,
      fullName: input.fullName,
      disclaimerAcceptedAt: input.disclaimerAcceptedAt ? new Date(input.disclaimerAcceptedAt) : null,
      lastCheckinAt: now,
      nextReminderAt: cycleTimes({ lastCheckinAt: now, createdAt: now, intervalDays: 90, graceDays: 30 }).cycleDueAt,
    })
    .onConflictDoNothing({ target: profiles.userId });
  const created = await db.query.profiles.findFirst({ where: eq(profiles.userId, input.userId) });
  if (!created) throw new Error("Could not create profile");
  return created;
}

export async function getProfile(userId: string): Promise<Profile | undefined> {
  return getDb().query.profiles.findFirst({ where: eq(profiles.userId, userId) });
}

export async function updateProfile(userId: string, data: { fullName: string; phone: string | null }) {
  await getDb().update(profiles).set({ fullName: data.fullName, phone: data.phone }).where(eq(profiles.userId, userId));
}

export async function acceptDisclaimer(userId: string) {
  await getDb().update(profiles).set({ disclaimerAcceptedAt: new Date() }).where(eq(profiles.userId, userId));
}

/**
 * Travelling somewhere without signal: no check-in is due before `until`.
 * Null goes back to the normal schedule. Setting a pause also counts as a check-in,
 * because the owner is clearly here.
 */
export async function setPause(userId: string, until: Date | null) {
  const profile = await getProfile(userId);
  if (!profile) throw new Error("Profile missing");
  const { cycleDueAt } = cycleTimes({ ...profile, intervalDays: profile.checkinIntervalDays, pausedUntil: until });
  await getDb().update(profiles).set({ pausedUntil: until, nextReminderAt: cycleDueAt }).where(eq(profiles.userId, userId));
  return cycleDueAt;
}

export async function updateCheckinSettings(
  userId: string,
  input: { intervalDays: number; graceDays: number; channels: Channel[] },
) {
  const db = getDb();
  const profile = await getProfile(userId);
  if (!profile) throw new Error("Profile missing");
  const channels = allowedChannels(profile.plan, input.channels);
  const { cycleDueAt } = cycleTimes({
    lastCheckinAt: profile.lastCheckinAt,
    createdAt: profile.createdAt,
    intervalDays: input.intervalDays,
    graceDays: input.graceDays,
    pausedUntil: profile.pausedUntil,
  });
  await db
    .update(profiles)
    .set({
      checkinIntervalDays: input.intervalDays,
      graceDays: input.graceDays,
      channels,
      nextReminderAt: profile.status === "active" ? cycleDueAt : profile.nextReminderAt,
    })
    .where(eq(profiles.userId, userId));
  return channels;
}
