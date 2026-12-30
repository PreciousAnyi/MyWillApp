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

/**
 * The same encryption for uploaded documents: "MWE1" + iv (12) + auth tag (16) + ciphertext.
 * Each file is tied to its storage key, so one stored file can't be swapped for another.
 */
const FILE_MARK = Buffer.from("MWE1");
const FILE_HEADER = FILE_MARK.length + 12 + 16;

export function isEncryptedBytes(data: Buffer): boolean {
  return data.length >= FILE_HEADER && data.subarray(0, FILE_MARK.length).equals(FILE_MARK);
}

export function encryptBytes(data: Buffer, storageKey: string): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv).setAAD(Buffer.from(storageKey));
  const ct = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([FILE_MARK, iv, cipher.getAuthTag(), ct]);
}

export function decryptBytes(data: Buffer, storageKey: string): Buffer {
  if (!isEncryptedBytes(data)) throw new Error("Stored file is not encrypted");
  const at = FILE_MARK.length;
  const decipher = createDecipheriv("aes-256-gcm", key(), data.subarray(at, at + 12)).setAAD(Buffer.from(storageKey));
  decipher.setAuthTag(data.subarray(at + 12, FILE_HEADER));
  return Buffer.concat([decipher.update(data.subarray(FILE_HEADER)), decipher.final()]);
}
