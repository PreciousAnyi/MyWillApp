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
    logger.error({ err, action }, "audit write failed");
  }
}
