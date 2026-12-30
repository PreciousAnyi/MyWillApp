import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { decrypt, decryptBytes, encrypt, encryptBytes } from "../crypto/encryption";
import { getDb } from "../db";
import { files, type FileRow } from "../db/schema";
import { UserFacingError } from "../errors";
import { getStorage } from "../storage";
import { checkUpload } from "../storage/validate";

/**
 * Validates (size + magic bytes), encrypts, stores under a random key, and records the file.
 * `userId` is always the OWNER the file belongs to (for evidence: the account owner).
 */
export async function storeFile(input: {
  userId: string;
  buffer: Buffer;
  originalName: string;
  purpose: "asset_doc" | "evidence";
  uploadedByTrusteeId?: string;
}): Promise<FileRow> {
  const check = checkUpload(input.buffer, input.originalName);
  if (!check.ok) throw new UserFacingError(check.error);
  const storageKey = `${input.userId}/${input.purpose}/${randomUUID()}.${check.ext}`;
  await getStorage().put(storageKey, encryptBytes(input.buffer, storageKey), check.mime);
  try {
    const [row] = await getDb()
      .insert(files)
      .values({
        userId: input.userId,
        storageKey,
        nameEncrypted: encrypt(check.safeName),
        mime: check.mime,
        size: check.size,
        purpose: input.purpose,
        uploadedByTrusteeId: input.uploadedByTrusteeId ?? null,
      })
      .returning();
    return row!;
  } catch (err) {
    await getStorage().remove([storageKey]).catch(() => undefined);
    throw err;
  }
}

export function fileName(row: Pick<FileRow, "nameEncrypted" | "originalName">): string {
  return decrypt(row.nameEncrypted) || row.originalName || "document";
}

export async function getOwnedFile(userId: string, fileId: string): Promise<FileRow | null> {
  if (!isUuid(fileId)) return null;
  const row = await getDb().query.files.findFirst({ where: and(eq(files.id, fileId), eq(files.userId, userId)) });
  return row ?? null;
}

export async function readFileBytes(row: FileRow): Promise<Buffer> {
  return decryptBytes(await getStorage().get(row.storageKey), row.storageKey);
}

export async function deleteOwnedFile(userId: string, fileId: string): Promise<boolean> {
  const row = await getOwnedFile(userId, fileId);
  if (!row) return false;
  await getDb().delete(files).where(and(eq(files.id, fileId), eq(files.userId, userId)));
  await getStorage().remove([row.storageKey]);
  return true;
}

export async function deleteAllFilesForUser(userId: string) {
  const rows = await getDb().select({ key: files.storageKey }).from(files).where(eq(files.userId, userId));
  await getStorage().remove(rows.map((r) => r.key));
  await getDb().delete(files).where(eq(files.userId, userId));
}

export function isUuid(v: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}

/** Headers for serving a private file. Non-images are always downloaded, never rendered. */
export function fileResponseHeaders(row: FileRow): Record<string, string> {
  const inline = row.mime.startsWith("image/");
  const name = fileName(row).replace(/"/g, "");
  return {
    "Content-Type": row.mime,
    "Content-Length": String(row.size),
    "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${name}"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
  };
}
