import { and, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import { assetSchema, type AssetInput } from "@/lib/validation";
import type { PlanId } from "@/config/plans";
import { assertCanAddAsset } from "../billing/limits";
import { decrypt, encrypt } from "../crypto/encryption";
import { getDb } from "../db";
import { assets, type Asset } from "../db/schema";
import { NotFoundError, UserFacingError } from "../errors";
import { deleteOwnedFile, getOwnedFile, isUuid } from "./files";

/** Decrypted view of an asset. Only ever returned to its owner or an approved beneficiary. */
export interface AssetView {
  id: string;
  category: string;
  name: string;
  institution: string;
  identifierHint: string;
  estimatedValueNgn: number | null;
  location: string;
  notes: string;
  docFileId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export function toView(a: Asset): AssetView {
  return {
    id: a.id,
    category: a.category,
    name: a.name,
    institution: a.institution ?? "",
    identifierHint: decrypt(a.identifierHintEncrypted),
    estimatedValueNgn: a.estimatedValueNgn === null ? null : Number(a.estimatedValueNgn),
    location: a.location ?? "",
    notes: decrypt(a.notesEncrypted),
    docFileId: a.docFileId,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
  };
}

function parse(input: AssetInput) {
  // Re-validate on the server, including the card-number / BVN guard.
  const result = assetSchema.safeParse(input);
  if (!result.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of result.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    throw new UserFacingError(Object.values(fieldErrors)[0] ?? "Please check the form.", fieldErrors);
  }
  const v = result.data;
  return {
    category: v.category,
    name: v.name,
    institution: v.institution || null,
    identifierHintEncrypted: encrypt(v.identifierHint),
    estimatedValueNgn: v.estimatedValueNgn === "" ? null : String(v.estimatedValueNgn),
    location: v.location || null,
    notesEncrypted: encrypt(v.notes),
  };
}

export async function listAssets(userId: string, filter: { q?: string; category?: string } = {}): Promise<AssetView[]> {
  const conditions = [eq(assets.userId, userId)];
  if (filter.category) conditions.push(eq(assets.category, filter.category));
  if (filter.q?.trim()) {
    const term = `%${filter.q.trim().replace(/[%_\\]/g, (c) => `\\${c}`)}%`;
    conditions.push(or(ilike(assets.name, term), ilike(assets.institution, term), ilike(assets.location, term))!);
  }
  const rows = await getDb().select().from(assets).where(and(...conditions)).orderBy(desc(assets.updatedAt));
  return rows.map(toView);
}

export async function getAsset(userId: string, id: string): Promise<AssetView | null> {
  if (!isUuid(id)) return null;
  const row = await getDb().query.assets.findFirst({ where: and(eq(assets.id, id), eq(assets.userId, userId)) });
  return row ? toView(row) : null;
}

export async function createAsset(userId: string, plan: PlanId, input: AssetInput, docFileId?: string | null) {
  const db = getDb();
  await assertCanAddAsset(db, userId, plan);
  const values = parse(input);
  if (docFileId && !(await getOwnedFile(userId, docFileId))) throw new NotFoundError("That document");
  const [row] = await db
    .insert(assets)
    .values({ ...values, userId, docFileId: docFileId ?? null })
    .returning({ id: assets.id });
  return row!.id;
}

export async function updateAsset(
  userId: string,
  id: string,
  input: AssetInput,
  doc?: { newFileId?: string | null; remove?: boolean },
) {
  const existing = await getAsset(userId, id);
  if (!existing) throw new NotFoundError("That asset");
  const values = parse(input);
  let docFileId = existing.docFileId;
  if (doc?.newFileId) {
    if (!(await getOwnedFile(userId, doc.newFileId))) throw new NotFoundError("That document");
    docFileId = doc.newFileId;
  } else if (doc?.remove) {
    docFileId = null;
  }
  await getDb()
    .update(assets)
    .set({ ...values, docFileId, updatedAt: new Date() })
    .where(and(eq(assets.id, id), eq(assets.userId, userId)));
  if (existing.docFileId && existing.docFileId !== docFileId) await deleteOwnedFile(userId, existing.docFileId);
}

export async function deleteAsset(userId: string, id: string): Promise<boolean> {
  const existing = await getAsset(userId, id);
  if (!existing) return false;
  await getDb().delete(assets).where(and(eq(assets.id, id), eq(assets.userId, userId)));
  if (existing.docFileId) await deleteOwnedFile(userId, existing.docFileId);
  return true;
}

export async function assetSummary(userId: string): Promise<{ count: number; totalNgn: number }> {
  const [row] = await getDb()
    .select({ n: count(), total: sql<string | null>`coalesce(sum(${assets.estimatedValueNgn}), 0)` })
    .from(assets)
    .where(eq(assets.userId, userId));
  return { count: Number(row?.n ?? 0), totalNgn: Number(row?.total ?? 0) };
}
