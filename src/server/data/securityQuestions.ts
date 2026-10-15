import { and, asc, eq } from "drizzle-orm";
import { securityQuestionsSchema, type SecurityQuestionsInput } from "@/lib/validation";
import { hashAnswer, HASH_PARAMS_RECORD } from "../crypto/answers";
import { getDb } from "../db";
import { securityQuestions } from "../db/schema";
import { UserFacingError } from "../errors";

export interface QuestionView {
  id: string;
  question: string;
  position: number;
}

/** Questions only. Hashes are never returned to any client. */
export async function listQuestions(userId: string): Promise<{ questions: QuestionView[]; hasPassphrase: boolean }> {
  const rows = await getDb()
    .select({
      id: securityQuestions.id,
      question: securityQuestions.question,
      position: securityQuestions.position,
      isPassphrase: securityQuestions.isPassphrase,
    })
    .from(securityQuestions)
    .where(eq(securityQuestions.userId, userId))
    .orderBy(asc(securityQuestions.position));
  return {
    questions: rows.filter((r) => !r.isPassphrase).map(({ isPassphrase: _p, ...q }) => q),
    hasPassphrase: rows.some((r) => r.isPassphrase),
  };
}

/** Replaces the whole set. Answers are normalized + Argon2id-hashed before they touch the DB. */
export async function setQuestions(userId: string, input: SecurityQuestionsInput) {
  const parsed = securityQuestionsSchema.safeParse(input);
  if (!parsed.success) throw new UserFacingError(parsed.error.issues[0]?.message ?? "Please check your questions.");
  const { items, passphrase } = parsed.data;

  const hashed = await Promise.all(
    items.map(async (item, i) => ({
      userId,
      question: item.question,
      answerHash: await hashAnswer(item.answer),
      hashParams: HASH_PARAMS_RECORD,
      isPassphrase: false,
      position: i,
    })),
  );
  if (passphrase) {
    hashed.push({
      userId,
      question: "Family passphrase",
      answerHash: await hashAnswer(passphrase),
      hashParams: HASH_PARAMS_RECORD,
      isPassphrase: true,
      position: 99,
    });
  }

  await getDb().transaction(async (tx) => {
    await tx.delete(securityQuestions).where(eq(securityQuestions.userId, userId));
    await tx.insert(securityQuestions).values(hashed);
  });
}

/** Internal, for release verification only. */
export async function getHashesForVerification(userId: string) {
  const rows = await getDb()
    .select()
    .from(securityQuestions)
    .where(eq(securityQuestions.userId, userId))
    .orderBy(asc(securityQuestions.position));
  return {
    questions: rows.filter((r) => !r.isPassphrase),
    passphrase: rows.find((r) => r.isPassphrase) ?? null,
  };
}

export async function deleteQuestion(userId: string, id: string) {
  await getDb().delete(securityQuestions).where(and(eq(securityQuestions.id, id), eq(securityQuestions.userId, userId)));
}
