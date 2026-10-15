import argon2 from "argon2";
import { normalizeAnswer, REQUIRED_CORRECT_RATIO } from "@/lib/answers";

/**
 * Security-question answers are normalized, then hashed with Argon2id.
 * argon2 generates a random 16-byte salt per hash and embeds it in the PHC string.
 */
export const ARGON2_PARAMS = {
  type: argon2.argon2id,
  memoryCost: 19456, // 19 MiB (OWASP 2024 minimum for Argon2id)
  timeCost: 2,
  parallelism: 1,
} as const;

export const HASH_PARAMS_RECORD = { algorithm: "argon2id", memoryCost: 19456, timeCost: 2, parallelism: 1, normalize: "v1" };

export async function hashAnswer(raw: string): Promise<string> {
  return argon2.hash(normalizeAnswer(raw), ARGON2_PARAMS);
}

/** argon2.verify compares in constant time. */
export async function verifyAnswer(hash: string, raw: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, normalizeAnswer(raw));
  } catch {
    return false;
  }
}

/**
 * Verifies every answer (always all of them, so timing doesn't leak which failed)
 * and returns only pass/fail. Never reveals which answer was wrong.
 */
export async function verifyAnswerSet(
  hashes: string[],
  provided: string[],
): Promise<{ passed: boolean; total: number }> {
  const results = await Promise.all(hashes.map((h, i) => verifyAnswer(h, provided[i] ?? "")));
  const correct = results.filter(Boolean).length;
  const total = hashes.length;
  return { passed: total > 0 && correct / total >= REQUIRED_CORRECT_RATIO, total };
}
