import { and, desc, eq, exists, inArray, ne, or, sql } from "drizzle-orm";
import { assetSchema, type AssetInput } from "@/lib/validation";
import type { PlanId } from "@/config/plans";
import { assertCanAddAsset } from "../billing/limits";
import { decrypt, encrypt } from "../crypto/encryption";
import { getDb, type Db } from "../db";
import { assets, assetTrustees, trustees, type Asset } from "../db/schema";
import { NotFoundError, UserFacingError } from "../errors";
import { deleteOwnedFile, getOwnedFile, isUuid } from "./files";

export type AssetSharing = { all: true } | { all: false; trusteeIds: string[] };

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
  sharing: AssetSharing;
  createdAt: Date;
  updatedAt: Date;
  reviewedAt: Date;
}

interface AssetDetails {
  category: string;
  name: string;
  institution: string;
  location: string;
  estimatedValueNgn: number | null;
}

export function sealDetails(d: AssetDetails): string {
  return encrypt(JSON.stringify(d))!;
}

function openDetails(a: Asset): AssetDetails {
  if (!a.detailsEncrypted) throw new Error("Asset details are missing. Run the migrations.");
  return JSON.parse(decrypt(a.detailsEncrypted)) as AssetDetails;
}

export function toView(a: Asset, sharedTrusteeIds: string[] = []): AssetView {
  return {
    id: a.id,
    ...openDetails(a),
    identifierHint: decrypt(a.identifierHintEncrypted),
    notes: decrypt(a.notesEncrypted),
    docFileId: a.docFileId,
    sharing: a.sharedWithAll ? { all: true } : { all: false, trusteeIds: sharedTrusteeIds },
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
    reviewedAt: a.reviewedAt,
  };
}

function parse(input: AssetInput) {
  const result = assetSchema.safeParse(input);
  if (!result.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of result.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    throw new UserFacingError(Object.values(fieldErrors)[0] ?? "Please check the form.", fieldErrors);
  }
  const v = result.data;
  return {
    detailsEncrypted: sealDetails({
      category: v.category,
      name: v.name,
      institution: v.institution || "",
      location: v.location || "",
      estimatedValueNgn: v.estimatedValueNgn === "" || v.estimatedValueNgn === undefined ? null : Math.round(Number(v.estimatedValueNgn) * 100) / 100,
    }),
    identifierHintEncrypted: encrypt(v.identifierHint),
    notesEncrypted: encrypt(v.notes),
  };
}

export async function listAssets(userId: string, filter: { q?: string; category?: string } = {}): Promise<AssetView[]> {
  const rows = await getDb().select().from(assets).where(eq(assets.userId, userId)).orderBy(desc(assets.updatedAt));
  // The database can't read these fields, so searching happens here, over one person's own list.
  const term = filter.q?.trim().toLowerCase();
  return (await withSharing(rows)).filter(
    (a) =>
      (!filter.category || a.category === filter.category) &&
      (!term || [a.name, a.institution, a.location].some((text) => text.toLowerCase().includes(term))),
  );
}

export async function getAsset(userId: string, id: string): Promise<AssetView | null> {
  if (!isUuid(id)) return null;
  const row = await getDb().query.assets.findFirst({ where: and(eq(assets.id, id), eq(assets.userId, userId)) });
  return row ? (await withSharing([row]))[0]! : null;
}

export async function withSharing(rows: Asset[]): Promise<AssetView[]> {
  const restricted = rows.filter((a) => !a.sharedWithAll).map((a) => a.id);
  const links = restricted.length
    ? await getDb().select().from(assetTrustees).where(inArray(assetTrustees.assetId, restricted))
    : [];
  return rows.map((a) => toView(a, links.filter((l) => l.assetId === a.id).map((l) => l.trusteeId)));
}

export function visibleToTrustee(trusteeId: string) {
  return or(
    eq(assets.sharedWithAll, true),
    exists(
      getDb()
        .select({ one: sql`1` })
        .from(assetTrustees)
        .where(and(eq(assetTrustees.assetId, assets.id), eq(assetTrustees.trusteeId, trusteeId))),
    ),
  )!;
}

async function setSharing(db: Db, userId: string, assetId: string, sharing: AssetSharing) {
  let trusteeIds: string[] = [];
  if (!sharing.all) {
    trusteeIds = [...new Set(sharing.trusteeIds.filter(isUuid))];
    const valid = trusteeIds.length
      ? await db
          .select({ id: trustees.id })
          .from(trustees)
          .where(and(eq(trustees.userId, userId), inArray(trustees.id, trusteeIds), ne(trustees.role, "verifier")))
      : [];
    if (valid.length === 0 || valid.length !== trusteeIds.length) {
      throw new UserFacingError("Please choose at least one of your beneficiaries for this asset.", {
        sharing: "Choose at least one person",
      });
    }
  }
  await db.update(assets).set({ sharedWithAll: sharing.all }).where(and(eq(assets.id, assetId), eq(assets.userId, userId)));
  await db.delete(assetTrustees).where(eq(assetTrustees.assetId, assetId));
  if (trusteeIds.length) await db.insert(assetTrustees).values(trusteeIds.map((trusteeId) => ({ userId, assetId, trusteeId })));
}

export async function createAsset(
  userId: string,
  plan: PlanId,
  input: AssetInput,
  docFileId?: string | null,
  sharing: AssetSharing = { all: true },
) {
  const db = getDb();
  await assertCanAddAsset(db, userId, plan);
  const values = parse(input);
  if (docFileId && !(await getOwnedFile(userId, docFileId))) throw new NotFoundError("That document");
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(assets)
      .values({ ...values, userId, docFileId: docFileId ?? null })
      .returning({ id: assets.id });
    await setSharing(tx, userId, row!.id, sharing);
    return row!.id;
  });
}

export async function updateAsset(
  userId: string,
  id: string,
  input: AssetInput,
  doc?: { newFileId?: string | null; remove?: boolean },
  sharing?: AssetSharing,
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
  await getDb().transaction(async (tx) => {
    await tx
      .update(assets)
      .set({ ...values, docFileId, updatedAt: new Date(), reviewedAt: new Date() })
      .where(and(eq(assets.id, id), eq(assets.userId, userId)));
    if (sharing) await setSharing(tx, userId, id, sharing);
  });
  if (existing.docFileId && existing.docFileId !== docFileId) await deleteOwnedFile(userId, existing.docFileId);
}

/** "Still correct": the owner looked and nothing has changed. */
export async function markAssetReviewed(userId: string, id: string): Promise<boolean> {
  if (!isUuid(id)) return false;
  const rows = await getDb()
    .update(assets)
    .set({ reviewedAt: new Date() })
    .where(and(eq(assets.id, id), eq(assets.userId, userId)))
    .returning({ id: assets.id });
  return rows.length > 0;
}

export async function deleteAsset(userId: string, id: string): Promise<boolean> {
  const existing = await getAsset(userId, id);
  if (!existing) return false;
  await getDb().delete(assets).where(and(eq(assets.id, id), eq(assets.userId, userId)));
  if (existing.docFileId) await deleteOwnedFile(userId, existing.docFileId);
  return true;
}

export async function assetSummary(userId: string): Promise<{ count: number; totalNgn: number }> {
  const rows = await getDb().select().from(assets).where(eq(assets.userId, userId));
  return { count: rows.length, totalNgn: rows.reduce((sum, a) => sum + (openDetails(a).estimatedValueNgn ?? 0), 0) };
}
