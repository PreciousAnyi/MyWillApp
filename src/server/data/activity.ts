import { and, desc, eq, notInArray, or } from "drizzle-orm";
import { getDb } from "../db";
import { auditLog, trustees } from "../db/schema";

const HIDDEN = ["checkin", "release:page_viewed"];

export interface ActivityItem {
  id: string;
  action: string;
  /** "you", "MyWillApp", or a trusted person's name. */
  who: string;
  at: Date;
}

/** What has happened on this account, for its owner. Never includes anyone else's records. */
export async function listActivity(userId: string, limit = 60): Promise<ActivityItem[]> {
  const db = getDb();
  const [rows, people] = await Promise.all([
    db
      .select({ id: auditLog.id, action: auditLog.action, actor: auditLog.actor, at: auditLog.createdAt })
      .from(auditLog)
      .where(and(or(eq(auditLog.actor, `user:${userId}`), eq(auditLog.target, `user:${userId}`)), notInArray(auditLog.action, HIDDEN)))
      .orderBy(desc(auditLog.createdAt))
      .limit(limit),
    db.select({ id: trustees.id, name: trustees.fullName }).from(trustees).where(eq(trustees.userId, userId)),
  ]);
  const names = new Map(people.map((p) => [`trustee:${p.id}`, p.name]));
  return rows.map((r) => ({
    id: r.id,
    action: r.action,
    at: r.at,
    who: r.actor === `user:${userId}` ? "you" : r.actor.startsWith("trustee:") ? (names.get(r.actor) ?? "A trusted person") : "MyWillApp",
  }));
}
