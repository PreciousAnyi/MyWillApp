import { getDb } from "./db";
import { auditLog } from "./db/schema";
import { logger } from "./logger";

export type Actor = `user:${string}` | `trustee:${string}` | `admin:${string}` | "system" | "anonymous";

/**
 * Append-only audit trail. Metadata must never contain PII, answers, tokens or notes.
 */
export async function audit(
  actor: Actor,
  action: string,
  target: string | null,
  metadata: Record<string, unknown> = {},
  ip?: string | null,
) {
  try {
    await getDb().insert(auditLog).values({ actor, action, target, metadata, ip: ip ?? null });
  } catch (err) {
    // Auditing must not break the user flow, but we want to know.
    logger.error({ err, action }, "audit write failed");
  }
}
