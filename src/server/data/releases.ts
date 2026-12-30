import { and, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { getPlan } from "@/config/plans";
import { getEnv } from "@/env";
import { DAY_MS, firstName } from "@/lib/format";
import { audit } from "../audit";
import { verifyAnswerSet } from "../crypto/answers";
import { hashToken, looksLikeToken } from "../crypto/tokens";
import { getDb } from "../db";
import {
  assets,
  files,
  profiles,
  releaseRequests,
  trusteeConfirmations,
  trustees,
  type Profile,
  type ReleaseRequest,
  type Trustee,
  type TrusteeConfirmation,
} from "../db/schema";
import { sendToOwner, sendToTrustee } from "../engine/notify";
import { APPROVED_TOKEN_TTL_DAYS } from "../engine/release";
import { logger } from "../logger";
import { getMessaging, withRetry } from "../messaging";
import { UserFacingError } from "../errors";
import * as templates from "../messaging/templates";
import { toView, visibleToTrustee, type AssetView } from "./assets";
import { fileName, isUuid, storeFile } from "./files";
import { lettersForTrustee, type ReleasedLetter } from "./letters";
import { getWishes } from "./wishes";
import { hasWishes, type Wishes } from "@/lib/wishes";
import { getHashesForVerification } from "./securityQuestions";

export const MAX_ATTEMPTS = 5;
export const LOCK_HOURS = 24;

export interface ReleaseContext {
  trustee: Trustee;
  owner: Profile;
  request: ReleaseRequest;
  confirmation: TrusteeConfirmation | null;
}

export type ReleaseStep = "verify" | "locked" | "evidence" | "waiting" | "approved" | "rejected";

export async function resolveReleaseToken(token: string, now = new Date()): Promise<ReleaseContext | null> {
  if (!looksLikeToken(token)) return null;
  const db = getDb();
  const trustee = await db.query.trustees.findFirst({ where: eq(trustees.accessTokenHash, hashToken(token)) });
  if (!trustee || !trustee.accessTokenExpiresAt || trustee.accessTokenExpiresAt <= now) return null;
  const owner = await db.query.profiles.findFirst({ where: eq(profiles.userId, trustee.userId) });
  if (!owner || owner.status !== "released") return null;
  const [request] = await db
    .select()
    .from(releaseRequests)
    .where(and(eq(releaseRequests.userId, owner.userId), inArray(releaseRequests.status, ["pending", "approved", "rejected"])))
    .orderBy(desc(releaseRequests.createdAt))
    .limit(1);
  if (!request) return null;
  const confirmation =
    (await db.query.trusteeConfirmations.findFirst({
      where: and(eq(trusteeConfirmations.releaseRequestId, request.id), eq(trusteeConfirmations.trusteeId, trustee.id)),
    })) ?? null;
  return { trustee, owner, request, confirmation };
}

export function stepFor(ctx: ReleaseContext, now = new Date()): ReleaseStep {
  if (ctx.request.status === "approved") return ctx.confirmation?.verifiedAt ? "approved" : "verify";
  if (ctx.request.status === "rejected") return "rejected";
  const c = ctx.confirmation;
  if (c?.lockedUntil && c.lockedUntil > now) return "locked";
  if (!c?.verifiedAt) return "verify";
  if (!c.confirmedAt) return "evidence";
  return "waiting";
}

export async function getVerificationQuestions(ownerId: string) {
  const { questions, passphrase } = await getHashesForVerification(ownerId);
  return { questions: questions.map((q) => q.question), hasPassphrase: Boolean(passphrase) };
}

async function getOrCreateConfirmation(ctx: ReleaseContext): Promise<TrusteeConfirmation> {
  if (ctx.confirmation) return ctx.confirmation;
  const db = getDb();
  await db
    .insert(trusteeConfirmations)
    .values({ releaseRequestId: ctx.request.id, trusteeId: ctx.trustee.id })
    .onConflictDoNothing();
  const row = await db.query.trusteeConfirmations.findFirst({
    where: and(eq(trusteeConfirmations.releaseRequestId, ctx.request.id), eq(trusteeConfirmations.trusteeId, ctx.trustee.id)),
  });
  return row!;
}

export type AnswerResult =
  | { ok: true }
  | { ok: false; reason: "invalid" | "locked"; message: string }
  | { ok: false; reason: "wrong"; message: string; attemptsLeft: number };

export async function submitAnswers(
  token: string,
  answers: string[],
  passphrase: string,
  ip: string | null,
  now = new Date(),
): Promise<AnswerResult> {
  const ctx = await resolveReleaseToken(token, now);
  if (!ctx || ctx.request.status !== "pending") {
    return { ok: false, reason: "invalid", message: "This link is no longer valid." };
  }
  const db = getDb();
  const conf = await getOrCreateConfirmation(ctx);
  if (conf.lockedUntil && conf.lockedUntil > now) {
    return { ok: false, reason: "locked", message: "Too many attempts. Please try again in 24 hours." };
  }
  if (conf.verifiedAt) return { ok: true };

  const { questions, passphrase: passRow } = await getHashesForVerification(ctx.owner.userId);
  const hashes = questions.map((q) => q.answerHash);
  const provided = questions.map((_, i) => answers[i] ?? "");
  if (passRow) {
    hashes.push(passRow.answerHash);
    provided.push(passphrase);
  }

  // Count the attempt first (atomically) so parallel guesses can't exceed the limit.
  const [updated] = await db
    .update(trusteeConfirmations)
    .set({ attempts: sql`${trusteeConfirmations.attempts} + 1` })
    .where(eq(trusteeConfirmations.id, conf.id))
    .returning({ attempts: trusteeConfirmations.attempts });
  await db
    .update(releaseRequests)
    .set({ attempts: sql`${releaseRequests.attempts} + 1` })
    .where(eq(releaseRequests.id, ctx.request.id));
  const attempts = updated?.attempts ?? MAX_ATTEMPTS;
  if (attempts > MAX_ATTEMPTS) {
    return { ok: false, reason: "locked", message: "Too many attempts. Please try again in 24 hours." };
  }

  // If the owner never set questions, identity rests on evidence + mandatory admin review.
  const noQuestions = hashes.length === 0;
  const { passed } = noQuestions ? { passed: true } : await verifyAnswerSet(hashes, provided);
  const actor = `trustee:${ctx.trustee.id}` as const;

  if (passed) {
    await db.update(trusteeConfirmations).set({ verifiedAt: now }).where(eq(trusteeConfirmations.id, conf.id));
    await audit(actor, "release:verified", `user:${ctx.owner.userId}`, { requestId: ctx.request.id, noQuestions }, ip);
    return { ok: true };
  }

  const locked = attempts >= MAX_ATTEMPTS;
  if (locked) {
    await db
      .update(trusteeConfirmations)
      .set({ lockedUntil: new Date(now.getTime() + LOCK_HOURS * 3600_000), attempts: 0 })
      .where(eq(trusteeConfirmations.id, conf.id));
  }
  await audit(actor, locked ? "release:locked" : "release:verify_failed", `user:${ctx.owner.userId}`, { requestId: ctx.request.id, attempts }, ip);
  await notifyFailedAttempt(ctx, attempts, now);

  if (locked) return { ok: false, reason: "locked", message: "Too many attempts. Please try again in 24 hours." };
  return {
    ok: false,
    reason: "wrong",
    attemptsLeft: MAX_ATTEMPTS - attempts,
    message: "Those answers didn't match what we have. Please check with others who were close to them and try again.",
  };
}

async function notifyFailedAttempt(ctx: ReleaseContext, attempt: number, now: Date) {
  const ownerName = ctx.owner.fullName || "the account owner";
  const trusteeName = ctx.trustee.fullName;
  const stage = `release_failed_${ctx.trustee.id}_${now.getTime()}_${attempt}`;
  const logCtx = { userId: ctx.owner.userId, stage, cycleDueAt: ctx.request.createdAt };
  const plan = getPlan(ctx.owner.plan);
  await sendToOwner(
    ctx.owner,
    plan.channels.filter((c) => c === "email" || (c === "sms" && ctx.owner.phone)),
    async () => templates.failedReleaseAttempt({ recipientName: firstName(ownerName), ownerName, trusteeName, isOwner: true }),
    logCtx,
  );
  const people = await getDb().select().from(trustees).where(eq(trustees.userId, ctx.owner.userId));
  for (const t of people) {
    await sendToTrustee(
      t,
      plan.channels.includes("sms"),
      templates.failedReleaseAttempt({ recipientName: firstName(t.fullName), ownerName, trusteeName, isOwner: false }),
      logCtx,
    );
  }
}

export async function submitEvidence(
  token: string,
  uploads: Array<{ buffer: Buffer; name: string }>,
  ip: string | null,
  now = new Date(),
): Promise<{ readyForReview: boolean }> {
  const ctx = await resolveReleaseToken(token, now);
  if (!ctx || ctx.request.status !== "pending") throw new UserFacingError("This link is no longer valid.");
  if (!ctx.confirmation?.verifiedAt) throw new UserFacingError("Please answer the questions first.");
  if (uploads.length < 2) throw new UserFacingError("Please add a photo of the owner and a supporting document.");

  const stored = [];
  for (const u of uploads.slice(0, 4)) {
    stored.push(
      await storeFile({ userId: ctx.owner.userId, buffer: u.buffer, originalName: u.name, purpose: "evidence", uploadedByTrusteeId: ctx.trustee.id }),
    );
  }
  const ids = stored.map((s) => s.id);
  const db = getDb();
  await db
    .update(trusteeConfirmations)
    .set({ evidenceFileIds: [...ctx.confirmation.evidenceFileIds, ...ids], confirmedAt: now })
    .where(eq(trusteeConfirmations.id, ctx.confirmation.id));

  const [{ n } = { n: 0 }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(trusteeConfirmations)
    .where(and(eq(trusteeConfirmations.releaseRequestId, ctx.request.id), isNotNull(trusteeConfirmations.confirmedAt)));
  const ready = Number(n) >= ctx.request.requiredConfirmations;

  await db
    .update(releaseRequests)
    .set({
      evidenceFileIds: [...ctx.request.evidenceFileIds, ...ids],
      trusteeId: ctx.request.trusteeId ?? ctx.trustee.id,
      readyForReviewAt: ready ? (ctx.request.readyForReviewAt ?? now) : null,
    })
    .where(eq(releaseRequests.id, ctx.request.id));

  await audit(`trustee:${ctx.trustee.id}`, "release:evidence_submitted", `user:${ctx.owner.userId}`, {
    requestId: ctx.request.id,
    files: ids.length,
    confirmations: Number(n),
    required: ctx.request.requiredConfirmations,
  }, ip);
  if (ready && !ctx.request.readyForReviewAt) await tellReviewers(ctx.request.id);
  return { readyForReview: ready };
}

/** We promise a decision within 48 hours, so the people who decide need to know at once. */
async function tellReviewers(requestId: string) {
  const env = getEnv();
  const admins = await getDb().select({ email: profiles.email }).from(profiles).where(eq(profiles.role, "admin"));
  const to = [...new Set([env.SUPPORT_EMAIL, ...admins.map((a) => a.email)])];
  const msg = templates.reviewReady({ url: new URL(`/admin/requests/${requestId}`, env.APP_URL).toString() });
  for (const email of to) {
    const r = await withRetry(() => getMessaging().email.sendEmail({ to: email, subject: msg.subject, text: msg.text, html: msg.html }));
    if (r.error) logger.error({ err: r.error, requestId }, "could not tell a reviewer");
  }
}

export async function listReleaseRequestsForAdmin() {
  const db = getDb();
  const rows = await db
    .select({
      id: releaseRequests.id,
      status: releaseRequests.status,
      createdAt: releaseRequests.createdAt,
      readyForReviewAt: releaseRequests.readyForReviewAt,
      attempts: releaseRequests.attempts,
      requiredConfirmations: releaseRequests.requiredConfirmations,
      ownerName: profiles.fullName,
      ownerEmail: profiles.email,
      decidedAt: releaseRequests.decidedAt,
    })
    .from(releaseRequests)
    .innerJoin(profiles, eq(profiles.userId, releaseRequests.userId))
    .orderBy(desc(releaseRequests.createdAt))
    .limit(200);
  return rows;
}

export async function getReleaseRequestForAdmin(id: string) {
  if (!isUuid(id)) return null;
  const db = getDb();
  const request = await db.query.releaseRequests.findFirst({ where: eq(releaseRequests.id, id) });
  if (!request) return null;
  const owner = await db.query.profiles.findFirst({ where: eq(profiles.userId, request.userId) });
  const people = await db.select().from(trustees).where(eq(trustees.userId, request.userId));
  const confs = await db.select().from(trusteeConfirmations).where(eq(trusteeConfirmations.releaseRequestId, id));
  const evidence = request.evidenceFileIds.length
    ? await db
        .select({ id: files.id, nameEncrypted: files.nameEncrypted, originalName: files.originalName, mime: files.mime, size: files.size, by: files.uploadedByTrusteeId, createdAt: files.createdAt })
        .from(files)
        .where(and(inArray(files.id, request.evidenceFileIds), eq(files.purpose, "evidence")))
    : [];
  const { questions } = await getHashesForVerification(request.userId);
  return {
    request,
    owner: owner ? { name: owner.fullName, email: owner.email, lastCheckinAt: owner.lastCheckinAt, status: owner.status } : null,
    hasQuestions: questions.length > 0,
    trustees: people.map((t) => {
      const c = confs.find((x) => x.trusteeId === t.id);
      return {
        id: t.id,
        fullName: t.fullName,
        relationship: t.relationship,
        role: t.role,
        verifiedAt: c?.verifiedAt ?? null,
        confirmedAt: c?.confirmedAt ?? null,
        attempts: c?.attempts ?? 0,
        lockedUntil: c?.lockedUntil ?? null,
      };
    }),
    evidence: evidence.map(({ nameEncrypted, originalName, ...f }) => ({ ...f, name: fileName({ nameEncrypted, originalName }) })),
  };
}

export async function decideReleaseRequest(adminUserId: string, id: string, approve: boolean, note: string, ip: string | null) {
  const db = getDb();
  const request = isUuid(id) ? await db.query.releaseRequests.findFirst({ where: eq(releaseRequests.id, id) }) : undefined;
  if (!request || request.status !== "pending") throw new UserFacingError("This request can't be changed any more.");
  if (approve && !request.readyForReviewAt) {
    throw new UserFacingError("Not enough trusted people have completed verification yet.");
  }
  const owner = await db.query.profiles.findFirst({ where: eq(profiles.userId, request.userId) });
  if (approve && owner?.status !== "released") throw new UserFacingError("The owner has checked in. This request was cancelled.");

  await db
    .update(releaseRequests)
    .set({ status: approve ? "approved" : "rejected", reviewerId: adminUserId, reviewerNote: note.slice(0, 1000), decidedAt: new Date() })
    .where(and(eq(releaseRequests.id, id), eq(releaseRequests.status, "pending")));
  if (approve) {
    // Links last 30 days while we verify. Once approved, give the family real time to read everything.
    await db
      .update(trustees)
      .set({ accessTokenExpiresAt: new Date(Date.now() + APPROVED_TOKEN_TTL_DAYS * DAY_MS) })
      .where(and(eq(trustees.userId, request.userId), isNotNull(trustees.accessTokenHash)));
  }
  await audit(`admin:${adminUserId}`, approve ? "release:approved" : "release:rejected", `user:${request.userId}`, { requestId: id }, ip);

  const confs = await db.select().from(trusteeConfirmations).where(eq(trusteeConfirmations.releaseRequestId, id));
  const people = await db.select().from(trustees).where(eq(trustees.userId, request.userId));
  const smsAllowed = owner ? getPlan(owner.plan).channels.includes("sms") : false;
  for (const t of people) {
    if (!confs.some((c) => c.trusteeId === t.id && c.verifiedAt)) continue;
    await sendToTrustee(
      t,
      smsAllowed,
      templates.releaseDecision({ trusteeName: firstName(t.fullName), ownerName: owner?.fullName || "your loved one", approved: approve }),
      null,
    );
  }
}

export function canViewInventory(ctx: ReleaseContext): boolean {
  return (
    ctx.request.status === "approved" &&
    ctx.owner.status === "released" &&
    Boolean(ctx.confirmation?.verifiedAt) &&
    (ctx.trustee.role === "beneficiary" || ctx.trustee.role === "both")
  );
}

export async function getInventoryForBeneficiary(
  token: string,
  ip: string | null,
  now = new Date(),
): Promise<{ ownerName: string; assets: AssetView[]; letters: ReleasedLetter[]; wishes: Wishes | null; trusteeName: string; openUntil: Date | null } | null> {
  const ctx = await resolveReleaseToken(token, now);
  if (!ctx || !canViewInventory(ctx)) return null;
  const rows = await getDb()
    .select()
    .from(assets)
    .where(and(eq(assets.userId, ctx.owner.userId), visibleToTrustee(ctx.trustee.id)));
  const [letters, wishes] = await Promise.all([lettersForTrustee(ctx.owner.userId, ctx.trustee.id), getWishes(ctx.owner.userId)]);
  await audit(`trustee:${ctx.trustee.id}`, "release:inventory_viewed", `user:${ctx.owner.userId}`, { assets: rows.length, letters: letters.length }, ip);
  // Beneficiaries never learn who else an asset was left to.
  return {
    ownerName: ctx.owner.fullName,
    trusteeName: ctx.trustee.fullName,
    assets: rows.map((r) => ({ ...toView(r), sharing: { all: true } as const })),
    letters,
    wishes: hasWishes(wishes) ? wishes : null,
    openUntil: ctx.trustee.accessTokenExpiresAt,
  };
}

export async function getBeneficiaryFile(token: string, fileId: string, ip: string | null, now = new Date()) {
  const ctx = await resolveReleaseToken(token, now);
  if (!ctx || !canViewInventory(ctx) || !isUuid(fileId)) return null;
  const db = getDb();
  const [linked] = await db
    .select({ id: assets.id })
    .from(assets)
    .where(and(eq(assets.userId, ctx.owner.userId), eq(assets.docFileId, fileId), visibleToTrustee(ctx.trustee.id)))
    .limit(1);
  if (!linked) return null;
  const file = await db.query.files.findFirst({ where: and(eq(files.id, fileId), eq(files.userId, ctx.owner.userId)) });
  if (!file) return null;
  await audit(`trustee:${ctx.trustee.id}`, "release:document_downloaded", `user:${ctx.owner.userId}`, { fileId }, ip);
  return file;
}

