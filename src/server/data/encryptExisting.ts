import { and, eq, isNull } from "drizzle-orm";
import { encrypt, encryptBytes, isEncryptedBytes } from "../crypto/encryption";
import type { Db } from "../db";
import { assets, files } from "../db/schema";
import { getStorage } from "../storage";
import { sealDetails } from "./assets";

/**
 * Encrypts assets and documents saved before they were encrypted (or brought back from an old backup).
 * Runs on every start, does nothing once finished, and is safe to stop halfway and run again.
 */
export async function encryptExisting(db: Db): Promise<{ assets: number; files: number; failed: number }> {
  const done = { assets: 0, files: 0, failed: 0 };

  for (const a of await db.select().from(assets).where(isNull(assets.detailsEncrypted))) {
    const detailsEncrypted = sealDetails({
      category: a.category ?? "other",
      name: a.name ?? "",
      institution: a.institution ?? "",
      location: a.location ?? "",
      estimatedValueNgn: a.estimatedValueNgn === null ? null : Number(a.estimatedValueNgn),
    });
    await db
      .update(assets)
      .set({ detailsEncrypted, category: null, name: null, institution: null, location: null, estimatedValueNgn: null })
      .where(and(eq(assets.id, a.id), isNull(assets.detailsEncrypted)));
    done.assets++;
  }

  for (const f of await db.select().from(files).where(isNull(files.nameEncrypted))) {
    try {
      const bytes = await getStorage().get(f.storageKey);
      if (!isEncryptedBytes(bytes)) await getStorage().replace(f.storageKey, encryptBytes(bytes, f.storageKey), f.mime);
      await db.update(files).set({ nameEncrypted: encrypt(f.originalName || "document"), originalName: null }).where(eq(files.id, f.id));
      done.files++;
    } catch (err) {
      // One unreadable file must not stop the app from starting. It is tried again next time.
      console.error(`Could not encrypt file ${f.id}:`, err instanceof Error ? err.message : err);
      done.failed++;
    }
  }
  return done;
}
