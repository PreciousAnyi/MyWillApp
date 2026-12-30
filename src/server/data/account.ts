import { desc, eq, sql } from "drizzle-orm";
import { getDb } from "../db";
import {
  auditLog,
  checkins,
  checkinTokens,
  files,
  letters,
  profiles,
  releaseRequests,
  reminderLog,
  securityQuestions,
  subscriptions,
  trustees,
  waitlist,
  wishes,
} from "../db/schema";
import { rowsOf } from "../ratelimit";
import { listAssets } from "./assets";
import { deleteAllFilesForUser, fileName } from "./files";
import { listLetters } from "./letters";
import { listQuestions } from "./securityQuestions";
import { listTrustees } from "./trustees";
import { getWishes } from "./wishes";

export async function exportUserData(userId: string) {
  const db = getDb();
  const profile = await db.query.profiles.findFirst({ where: eq(profiles.userId, userId) });
  const [assetList, trusteeList, questions, checkinList, fileList, letterList, wishList] = await Promise.all([
    listAssets(userId),
    listTrustees(userId),
    listQuestions(userId),
    db.select({ source: checkins.source, at: checkins.createdAt }).from(checkins).where(eq(checkins.userId, userId)).orderBy(desc(checkins.createdAt)),
    db.select({ id: files.id, nameEncrypted: files.nameEncrypted, originalName: files.originalName, mime: files.mime, size: files.size, purpose: files.purpose, createdAt: files.createdAt }).from(files).where(eq(files.userId, userId)),
    listLetters(userId),
    getWishes(userId),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    note: "Security-question answers are stored only as one-way hashes and cannot be exported.",
    profile: profile && {
      email: profile.email,
      fullName: profile.fullName,
      phone: profile.phone,
      plan: profile.plan,
      checkinIntervalDays: profile.checkinIntervalDays,
      graceDays: profile.graceDays,
      channels: profile.channels,
      lastCheckinAt: profile.lastCheckinAt,
      status: profile.status,
      createdAt: profile.createdAt,
    },
    assets: assetList,
    trustees: trusteeList.map(({ userId: _u, ...t }) => t),
    letters: letterList,
    finalWishes: wishList,
    securityQuestions: questions,
    checkins: checkinList,
    files: fileList.map(({ nameEncrypted, originalName, ...f }) => ({ ...f, name: fileName({ nameEncrypted, originalName }) })),
  };
}

/**
 * Hard-deletes all app rows and stored files for the user. The caller then deletes
 * the Supabase auth user (which would also cascade, but we don't rely on it).
 */
export async function deleteUserData(userId: string) {
  await deleteAllFilesForUser(userId);
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.delete(releaseRequests).where(eq(releaseRequests.userId, userId));
    await tx.delete(reminderLog).where(eq(reminderLog.userId, userId));
    await tx.delete(checkinTokens).where(eq(checkinTokens.userId, userId));
    await tx.delete(checkins).where(eq(checkins.userId, userId));
    await tx.delete(securityQuestions).where(eq(securityQuestions.userId, userId));
    await tx.delete(letters).where(eq(letters.userId, userId));
    await tx.delete(wishes).where(eq(wishes.userId, userId));
    await tx.delete(subscriptions).where(eq(subscriptions.userId, userId));
    await tx.delete(trustees).where(eq(trustees.userId, userId));
    await tx.execute(sql`delete from assets where user_id = ${userId}`);
    await tx.delete(files).where(eq(files.userId, userId));
    await tx.delete(waitlist).where(eq(waitlist.userId, userId));
    await tx.delete(profiles).where(eq(profiles.userId, userId));
  });
}

export interface SessionInfo {
  id: string;
  createdAt: Date;
  updatedAt: Date | null;
  userAgent: string | null;
}

export async function listAuthSessions(userId: string): Promise<SessionInfo[]> {
  try {
    const result = await getDb().execute(
      sql`select id, created_at, updated_at, user_agent from auth.sessions where user_id = ${userId} order by updated_at desc nulls last limit 20`,
    );
    return rowsOf<{ id: string; created_at: string; updated_at: string | null; user_agent: string | null }>(result).map((r) => ({
      id: r.id,
      createdAt: new Date(r.created_at),
      updatedAt: r.updated_at ? new Date(r.updated_at) : null,
      userAgent: r.user_agent,
    }));
  } catch {
    return [];
  }
}

export async function joinWaitlist(userId: string, email: string, plan: "family" | "legacy", billing: "monthly" | "yearly") {
  await getDb()
    .insert(waitlist)
    .values({ userId, email, plan, billing })
    .onConflictDoUpdate({ target: [waitlist.userId, waitlist.plan], set: { billing } });
}

export async function listAuditLog(limit = 100, offset = 0) {
  return getDb().select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(limit).offset(offset);
}

export async function setAdminByEmail(email: string): Promise<boolean> {
  const rows = await getDb()
    .update(profiles)
    .set({ role: "admin" })
    .where(eq(sql`lower(${profiles.email})`, email.toLowerCase()))
    .returning({ id: profiles.id });
  return rows.length > 0;
}
