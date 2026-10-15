import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { getEnv } from "@/env";

/**
 * Server-side encryption at rest with AES-256-GCM.
 * This is defence in depth against a leaked database dump. It is NOT end-to-end
 * encryption: the server holds APP_ENCRYPTION_KEY and can decrypt.
 *
 * Format: "v1:<iv b64>:<auth tag b64>:<ciphertext b64>" with a random 12-byte IV per value.
 */
const VERSION = "v1";

function key(): Buffer {
  return Buffer.from(getEnv().APP_ENCRYPTION_KEY, "base64");
}

export function encrypt(plaintext: string | null | undefined): string | null {
  if (plaintext === null || plaintext === undefined || plaintext === "") return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString("base64"), tag.toString("base64"), ct.toString("base64")].join(":");
}

export function decrypt(payload: string | null | undefined): string {
  if (!payload) return "";
  const [version, ivB64, tagB64, ctB64] = payload.split(":");
  if (version !== VERSION || !ivB64 || !tagB64 || ctB64 === undefined) {
    throw new Error("Unrecognised ciphertext format");
  }
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(ctB64, "base64")), decipher.final()]).toString("utf8");
}
