import { eq } from "drizzle-orm";
import { EMPTY_WISHES, wishesSchema, type Wishes, type WishesInput } from "@/lib/wishes";
import { decrypt, encrypt } from "../crypto/encryption";
import { getDb } from "../db";
import { wishes } from "../db/schema";
import { UserFacingError } from "../errors";

export async function getWishes(userId: string): Promise<Wishes> {
  const row = await getDb().query.wishes.findFirst({ where: eq(wishes.userId, userId) });
  if (!row?.contentEncrypted) return EMPTY_WISHES;
  return { ...EMPTY_WISHES, ...(JSON.parse(decrypt(row.contentEncrypted)) as Partial<Wishes>) };
}

export async function saveWishes(userId: string, input: WishesInput) {
  const parsed = wishesSchema.safeParse(input);
  if (!parsed.success) throw new UserFacingError(parsed.error.issues[0]?.message ?? "Please check the form.");
  const contentEncrypted = encrypt(JSON.stringify(parsed.data));
  await getDb()
    .insert(wishes)
    .values({ userId, contentEncrypted })
    .onConflictDoUpdate({ target: wishes.userId, set: { contentEncrypted, updatedAt: new Date() } });
}
