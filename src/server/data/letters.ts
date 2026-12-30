import { and, asc, count, desc, eq, ne, or } from "drizzle-orm";
import { getPlan, type PlanId } from "@/config/plans";
import { letterSchema, type LetterInput } from "@/lib/validation";
import { decrypt, encrypt } from "../crypto/encryption";
import { getDb } from "../db";
import { letters, trustees, type Letter } from "../db/schema";
import { NotFoundError, PlanLimitError, UserFacingError } from "../errors";
import { isUuid } from "./files";

export interface LetterView {
  id: string;
  title: string;
  body: string;
  /** "all", a beneficiary's id, or null when the person it was for has been removed. */
  to: string | null;
  updatedAt: Date;
}

export interface ReleasedLetter {
  id: string;
  title: string;
  body: string;
  onlyYou: boolean;
}

const toView = (l: Letter): LetterView => ({
  id: l.id,
  title: decrypt(l.titleEncrypted),
  body: decrypt(l.bodyEncrypted),
  to: l.sharedWithAll ? "all" : l.trusteeId,
  updatedAt: l.updatedAt,
});

async function parse(userId: string, input: LetterInput) {
  const parsed = letterSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    throw new UserFacingError(Object.values(fieldErrors)[0] ?? "Please check your letter.", fieldErrors);
  }
  const { title, body, to } = parsed.data;
  if (to !== "all") {
    const person = isUuid(to)
      ? await getDb().query.trustees.findFirst({ where: and(eq(trustees.id, to), eq(trustees.userId, userId), ne(trustees.role, "verifier")) })
      : undefined;
    if (!person) throw new UserFacingError("Please choose who this letter is for.", { to: "Choose one of your beneficiaries" });
  }
  return {
    titleEncrypted: encrypt(title)!,
    bodyEncrypted: encrypt(body)!,
    sharedWithAll: to === "all",
    trusteeId: to === "all" ? null : to,
  };
}

export async function listLetters(userId: string): Promise<LetterView[]> {
  const rows = await getDb().select().from(letters).where(eq(letters.userId, userId)).orderBy(desc(letters.updatedAt));
  return rows.map(toView);
}

export async function getLetter(userId: string, id: string): Promise<LetterView | null> {
  if (!isUuid(id)) return null;
  const row = await getDb().query.letters.findFirst({ where: and(eq(letters.id, id), eq(letters.userId, userId)) });
  return row ? toView(row) : null;
}

export async function createLetter(userId: string, plan: PlanId, input: LetterInput): Promise<string> {
  const values = await parse(userId, input);
  const limit = getPlan(plan).maxLetters;
  if (limit !== null) {
    const [row] = await getDb().select({ n: count() }).from(letters).where(eq(letters.userId, userId));
    if ((row?.n ?? 0) >= limit) throw new PlanLimitError(`The ${getPlan(plan).name} plan includes ${limit === 1 ? "1 letter" : `${limit} letters`}. Upgrade to write more.`);
  }
  const [created] = await getDb().insert(letters).values({ ...values, userId }).returning({ id: letters.id });
  return created!.id;
}

export async function updateLetter(userId: string, id: string, input: LetterInput) {
  if (!(await getLetter(userId, id))) throw new NotFoundError("That letter");
  const values = await parse(userId, input);
  await getDb().update(letters).set({ ...values, updatedAt: new Date() }).where(and(eq(letters.id, id), eq(letters.userId, userId)));
}

export async function deleteLetter(userId: string, id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const gone = await getDb().delete(letters).where(and(eq(letters.id, id), eq(letters.userId, userId))).returning({ id: letters.id });
  return gone.length > 0;
}

/** Call only after canViewInventory(): what one beneficiary may read. */
export async function lettersForTrustee(ownerId: string, trusteeId: string): Promise<ReleasedLetter[]> {
  const rows = await getDb()
    .select()
    .from(letters)
    .where(and(eq(letters.userId, ownerId), or(eq(letters.sharedWithAll, true), eq(letters.trusteeId, trusteeId))))
    .orderBy(asc(letters.sharedWithAll), asc(letters.createdAt));
  return rows.map((l) => ({ id: l.id, title: decrypt(l.titleEncrypted), body: decrypt(l.bodyEncrypted), onlyYou: !l.sharedWithAll }));
}
