/**
 * Server-side plan enforcement. The UI may hide buttons, but only these checks count.
 */
import { count, eq } from "drizzle-orm";
import { getPlan, type Channel, type PlanId } from "@/config/plans";
import type { Db } from "../db";
import { assets, trustees } from "../db/schema";
import { PlanLimitError } from "../errors";

export async function assertCanAddAsset(db: Db, userId: string, plan: PlanId) {
  const limit = getPlan(plan).maxAssets;
  if (limit === null) return;
  const [row] = await db.select({ n: count() }).from(assets).where(eq(assets.userId, userId));
  if ((row?.n ?? 0) >= limit) {
    throw new PlanLimitError(`The ${getPlan(plan).name} plan includes up to ${limit} assets. Upgrade to add more.`);
  }
}

export async function assertCanAddTrustee(db: Db, userId: string, plan: PlanId) {
  const limit = getPlan(plan).maxTrustees;
  const [row] = await db.select({ n: count() }).from(trustees).where(eq(trustees.userId, userId));
  if ((row?.n ?? 0) >= limit) {
    const people = limit === 1 ? "1 trusted person" : `${limit} trusted people`;
    throw new PlanLimitError(`The ${getPlan(plan).name} plan includes ${people}. Upgrade to add more.`);
  }
}

export function assertCanUploadDocuments(plan: PlanId) {
  if (!getPlan(plan).documentUploads) {
    throw new PlanLimitError("Document uploads are part of the Family and Legacy plans.");
  }
}

/** Drops channels the plan doesn't include. Email is always kept. */
export function allowedChannels(plan: PlanId, requested: Channel[]): Channel[] {
  const allowed = new Set(getPlan(plan).channels);
  const out = requested.filter((c) => allowed.has(c));
  return out.includes("email") ? out : ["email", ...out];
}
