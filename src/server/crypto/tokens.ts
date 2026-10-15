import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getEnv } from "@/env";

/**
 * One-time link tokens (check-in and release links).
 * The raw token goes only into the link; the database stores an HMAC-SHA256
 * of it keyed with TOKEN_SECRET, so a database leak cannot be turned into working links.
 */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHmac("sha256", getEnv().TOKEN_SECRET).update(token).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

/** Cheap shape check before touching the database. */
export function looksLikeToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{40,64}$/.test(token);
}
