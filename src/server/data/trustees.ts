import { and, asc, eq } from "drizzle-orm";
import type { PlanId } from "@/config/plans";
import { normalizePhone } from "@/lib/phone";
import { trusteeSchema, type TrusteeInput } from "@/lib/validation";
import { assertCanAddTrustee } from "../billing/limits";
import { getDb } from "../db";
import { trustees, type Trustee } from "../db/schema";
import { NotFoundError, UserFacingError } from "../errors";
import { isUuid } from "./files";

export type TrusteeView = Omit<Trustee, "accessTokenHash" | "accessTokenExpiresAt" | "inviteTokenHash" | "inviteExpiresAt">;

function toView(t: Trustee): TrusteeView {
  const { accessTokenHash: _h, accessTokenExpiresAt: _e, inviteTokenHash: _i, inviteExpiresAt: _x, ...rest } = t;
  return rest;
}

function parse(input: TrusteeInput, plan: PlanId) {
  const result = trusteeSchema.safeParse(input);
  if (!result.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of result.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    throw new UserFacingError(Object.values(fieldErrors)[0] ?? "Please check the form.", fieldErrors);
  }
  const v = result.data;
  if (plan === "free" && !v.email) {
    throw new UserFacingError("On the Free plan we reach trusted people by email, so please add one.", {
      email: "Email is required on the Free plan",
    });
  }
  return {
    fullName: v.fullName,
    relationship: v.relationship,
    phoneE164: normalizePhone(v.phone)!,
    email: v.email || null,
    role: v.role,
  };
}

export async function listTrustees(userId: string): Promise<TrusteeView[]> {
  const rows = await getDb().select().from(trustees).where(eq(trustees.userId, userId)).orderBy(asc(trustees.createdAt));
  return rows.map(toView);
}

export async function getTrustee(userId: string, id: string): Promise<TrusteeView | null> {
  if (!isUuid(id)) return null;
  const row = await getDb().query.trustees.findFirst({ where: and(eq(trustees.id, id), eq(trustees.userId, userId)) });
  return row ? toView(row) : null;
}

export async function createTrustee(userId: string, plan: PlanId, input: TrusteeInput): Promise<string> {
  const db = getDb();
  const values = parse(input, plan);
  await assertCanAddTrustee(db, userId, plan);
  const [row] = await db.insert(trustees).values({ ...values, userId }).returning({ id: trustees.id });
  return row!.id;
}

export async function updateTrustee(userId: string, plan: PlanId, id: string, input: TrusteeInput) {
  const before = await getTrustee(userId, id);
  if (!before) throw new NotFoundError("That person");
  const values = parse(input, plan);
  // A different email or phone may be a different person: any earlier answer no longer counts.
  const samePerson = before.email === values.email && before.phoneE164 === values.phoneE164;
  const reset = samePerson ? {} : { inviteStatus: "none" as const, inviteTokenHash: null, inviteExpiresAt: null, invitedAt: null, inviteRespondedAt: null };
  await getDb().update(trustees).set({ ...values, ...reset }).where(and(eq(trustees.id, id), eq(trustees.userId, userId)));
}

export async function deleteTrustee(userId: string, id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const deleted = await getDb()
    .delete(trustees)
    .where(and(eq(trustees.id, id), eq(trustees.userId, userId)))
    .returning({ id: trustees.id });
  return deleted.length > 0;
}

export async function listBeneficiaries(userId: string): Promise<Array<{ id: string; fullName: string; relationship: string }>> {
  return (await listTrustees(userId))
    .filter((t) => t.role !== "verifier")
    .map(({ id, fullName, relationship }) => ({ id, fullName, relationship }));
}

export async function listTrusteeRowsForOwner(userId: string): Promise<Trustee[]> {
  return getDb().select().from(trustees).where(eq(trustees.userId, userId));
}
