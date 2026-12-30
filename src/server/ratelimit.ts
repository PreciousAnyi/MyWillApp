import { sql } from "drizzle-orm";
import { getDb } from "./db";

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  limit: number;
}

export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
  const db = getDb();
  const rows = await db.execute<{ count: number }>(sql`
    insert into rate_limits (key, count, window_start)
    values (${key}, 1, now())
    on conflict (key) do update set
      count = case
        when rate_limits.window_start < now() - make_interval(secs => ${windowSeconds}) then 1
        else rate_limits.count + 1
      end,
      window_start = case
        when rate_limits.window_start < now() - make_interval(secs => ${windowSeconds}) then now()
        else rate_limits.window_start
      end
    returning count
  `);
  const count = Number(rowsOf<{ count: number }>(rows)[0]?.count ?? 0);
  return { allowed: count <= limit, count, limit };
}

export async function rateLimitAll(
  checks: Array<{ key: string; limit: number; windowSeconds: number }>,
): Promise<boolean> {
  const results = await Promise.all(checks.map((c) => rateLimit(c.key, c.limit, c.windowSeconds)));
  return results.every((r) => r.allowed);
}

export function rowsOf<T>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  const r = result as { rows?: T[] };
  return r.rows ?? [];
}

export const LIMITS = {
  login: { limit: 10, windowSeconds: 15 * 60 },
  signup: { limit: 5, windowSeconds: 60 * 60 },
  forgot: { limit: 5, windowSeconds: 60 * 60 },
  checkinLink: { limit: 20, windowSeconds: 60 * 60 },
  releaseIp: { limit: 30, windowSeconds: 60 * 60 },
  twoStep: { limit: 8, windowSeconds: 15 * 60 },
  inviteIp: { limit: 30, windowSeconds: 60 * 60 },
  upload: { limit: 30, windowSeconds: 60 * 60 },
} as const;
