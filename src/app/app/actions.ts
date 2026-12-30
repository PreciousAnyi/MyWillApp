"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fail, ok, type ActionResult } from "@/lib/utils";
import { normalizePhone } from "@/lib/phone";
import {
  assetSchema,
  changePasswordSchema,
  checkinSettingsSchema,
  letterSchema,
  MAX_PAUSE_DAYS,
  pauseSchema,
  profileSchema,
  securityQuestionsSchema,
  trusteeSchema,
  twoStepCodeSchema,
} from "@/lib/validation";
import { wishesSchema } from "@/lib/wishes";
import { authedAction, fieldErrorsOf, fileFromForm } from "@/server/actions";
import { audit } from "@/server/audit";
import { requireUser, getClientIp, hasTwoStep } from "@/server/auth/session";
import { createSupabaseServerClient, getSupabaseAdmin } from "@/server/auth/supabase";
import { assertCanUploadDocuments } from "@/server/billing/limits";
import { cancelPlan, checkPayments, getSubscription, startCheckout } from "@/server/billing/subscriptions";
import { getCapabilities } from "@/server/capabilities";
import { deleteUserData, joinWaitlist } from "@/server/data/account";
import { createAsset, deleteAsset, markAssetReviewed, updateAsset, type AssetSharing } from "@/server/data/assets";
import { recordCheckin } from "@/server/data/checkins";
import { deleteOwnedFile, storeFile } from "@/server/data/files";
import { inviteTrustee } from "@/server/data/invites";
import { createLetter, deleteLetter, updateLetter } from "@/server/data/letters";
import { acceptDisclaimer, setPause, updateCheckinSettings, updateProfile } from "@/server/data/profiles";
import { setQuestions } from "@/server/data/securityQuestions";
import { createTrustee, deleteTrustee, updateTrustee } from "@/server/data/trustees";
import { saveWishes } from "@/server/data/wishes";
import { UserFacingError } from "@/server/errors";
import { LIMITS, rateLimitAll } from "@/server/ratelimit";
import { DAY_MS, formatDate } from "@/lib/format";

export async function acceptDisclaimerAction(acknowledged: boolean): Promise<ActionResult> {
  const { profile } = await requireUser();
  if (acknowledged !== true) return fail("Please confirm you understand MyWillApp is not a legal will.");
  await acceptDisclaimer(profile.userId);
  await audit(`user:${profile.userId}`, "disclaimer:accepted", `user:${profile.userId}`, {}, await getClientIp());
  redirect("/app");
}

export async function checkinAction(): Promise<ActionResult<{ nextDue: string }>> {
  return authedAction("checkin", async ({ profile }) => {
    const { nextDueAt } = await recordCheckin(profile.userId, "app");
    revalidatePath("/app", "layout");
    return ok({ nextDue: formatDate(nextDueAt) }, `Thank you. Your next check-in is due ${formatDate(nextDueAt)}.`);
  });
}

function assetInputFrom(form: FormData) {
  const get = (k: string) => (form.get(k) as string | null) ?? "";
  return {
    category: get("category"),
    name: get("name"),
    institution: get("institution"),
    identifierHint: get("identifierHint"),
    estimatedValueNgn: get("estimatedValueNgn").replace(/[,\s₦]/g, ""),
    location: get("location"),
    notes: get("notes"),
  };
}

function sharingFrom(form: FormData): AssetSharing | undefined {
  const mode = form.get("shareMode");
  if (mode === "selected") return { all: false, trusteeIds: form.getAll("trusteeIds").map(String) };
  if (mode === "all") return { all: true };
  return undefined;
}

async function maybeStoreDoc(userId: string, plan: Parameters<typeof assertCanUploadDocuments>[0], form: FormData) {
  const file = await fileFromForm(form, "document");
  if (!file) return null;
  assertCanUploadDocuments(plan);
  if (!(await rateLimitAll([{ key: `upload:${userId}`, ...LIMITS.upload }]))) {
    throw new UserFacingError("You've uploaded a lot of files in a short time. Please try again later.");
  }
  const row = await storeFile({ userId, buffer: file.buffer, originalName: file.name, purpose: "asset_doc" });
  return row.id;
}

export async function createAssetAction(form: FormData): Promise<ActionResult<{ id: string }>> {
  return authedAction("createAsset", async ({ profile }) => {
    const input = assetInputFrom(form);
    const parsed = assetSchema.safeParse(input);
    if (!parsed.success) return fail("Please check the highlighted fields.", fieldErrorsOf(parsed.error.issues));
    const docId = await maybeStoreDoc(profile.userId, profile.plan, form);
    try {
      const id = await createAsset(profile.userId, profile.plan, parsed.data, docId, sharingFrom(form));
      await audit(`user:${profile.userId}`, "asset:create", `asset:${id}`);
      revalidatePath("/app", "layout");
      return ok({ id }, "Asset saved.");
    } catch (err) {
      if (docId) await deleteOwnedFile(profile.userId, docId);
      throw err;
    }
  });
}

export async function updateAssetAction(id: string, form: FormData): Promise<ActionResult> {
  return authedAction("updateAsset", async ({ profile }) => {
    const input = assetInputFrom(form);
    const parsed = assetSchema.safeParse(input);
    if (!parsed.success) return fail("Please check the highlighted fields.", fieldErrorsOf(parsed.error.issues));
    const newFileId = await maybeStoreDoc(profile.userId, profile.plan, form);
    try {
      await updateAsset(profile.userId, id, parsed.data, { newFileId, remove: form.get("removeDocument") === "1" }, sharingFrom(form));
    } catch (err) {
      if (newFileId) await deleteOwnedFile(profile.userId, newFileId);
      throw err;
    }
    await audit(`user:${profile.userId}`, "asset:update", `asset:${id}`);
    revalidatePath("/app", "layout");
    return ok(undefined, "Changes saved.");
  });
}

export async function deleteAssetAction(id: string): Promise<ActionResult> {
  return authedAction("deleteAsset", async ({ profile }) => {
    const deleted = await deleteAsset(profile.userId, id);
    if (!deleted) return fail("That asset could not be found.");
    await audit(`user:${profile.userId}`, "asset:delete", `asset:${id}`);
    revalidatePath("/app", "layout");
    return ok(undefined, "Asset deleted.");
  });
}

export async function saveTrusteeAction(id: string | null, input: unknown): Promise<ActionResult> {
  return authedAction("saveTrustee", async ({ profile }) => {
    const parsed = trusteeSchema.safeParse(input);
    if (!parsed.success) return fail("Please check the highlighted fields.", fieldErrorsOf(parsed.error.issues));
    if (id) await updateTrustee(profile.userId, profile.plan, id, parsed.data);
    else id = await createTrustee(profile.userId, profile.plan, parsed.data);
    await audit(`user:${profile.userId}`, "trustee:save", `trustee:${id}`);
    revalidatePath("/app", "layout");
    return ok(undefined, "Saved.");
  });
}

export async function deleteTrusteeAction(id: string): Promise<ActionResult> {
  return authedAction("deleteTrustee", async ({ profile }) => {
    if (!(await deleteTrustee(profile.userId, id))) return fail("That person could not be found.");
    await audit(`user:${profile.userId}`, "trustee:delete", `trustee:${id}`);
    revalidatePath("/app", "layout");
    return ok(undefined, "Removed.");
  });
}

export async function saveQuestionsAction(input: unknown): Promise<ActionResult> {
  return authedAction("saveQuestions", async ({ profile }) => {
    const parsed = securityQuestionsSchema.safeParse(input);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Please check your questions.");
    await setQuestions(profile.userId, parsed.data);
    await audit(`user:${profile.userId}`, "questions:save", `user:${profile.userId}`, { count: parsed.data.items.length, passphrase: Boolean(parsed.data.passphrase) });
    revalidatePath("/app", "layout");
    return ok(undefined, "Your questions are saved. Answers are stored as secure hashes, so even we can't read them.");
  });
}

export async function saveCheckinSettingsAction(input: unknown): Promise<ActionResult> {
  return authedAction("saveCheckinSettings", async ({ profile }) => {
    const parsed = checkinSettingsSchema.safeParse(input);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Please check your settings.");
    const channels = await updateCheckinSettings(profile.userId, parsed.data);
    revalidatePath("/app", "layout");
    const dropped = parsed.data.channels.filter((c) => !channels.includes(c));
    return ok(undefined, dropped.length ? "Saved. SMS and WhatsApp reminders are part of the Family plan." : "Check-in settings saved.");
  });
}

export async function saveProfileAction(input: unknown): Promise<ActionResult> {
  return authedAction("saveProfile", async ({ profile }) => {
    const parsed = profileSchema.safeParse(input);
    if (!parsed.success) return fail("Please check the highlighted fields.", fieldErrorsOf(parsed.error.issues));
    await updateProfile(profile.userId, { fullName: parsed.data.fullName, phone: parsed.data.phone ? normalizePhone(parsed.data.phone) : null });
    revalidatePath("/app", "layout");
    return ok(undefined, "Profile saved.");
  });
}

export async function changePasswordAction(input: unknown): Promise<ActionResult> {
  return authedAction("changePassword", async ({ profile }) => {
    const parsed = changePasswordSchema.safeParse(input);
    if (!parsed.success) return fail("Please check the highlighted fields.", fieldErrorsOf(parsed.error.issues));
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
    if (error) return fail(error.code === "same_password" ? "That's your current password. Please choose a new one." : "We couldn't change your password. Please try again.");
    await audit(`user:${profile.userId}`, "auth:password_changed", `user:${profile.userId}`, {}, await getClientIp());
    return ok(undefined, "Password changed.");
  });
}

export async function signOutEverywhereAction(): Promise<ActionResult> {
  const { profile } = await requireUser();
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: "global" });
  await audit(`user:${profile.userId}`, "auth:signout_all", `user:${profile.userId}`, {}, await getClientIp());
  redirect("/login");
}

export async function deleteAccountAction(confirmation: string): Promise<ActionResult> {
  const { profile } = await requireUser();
  if (confirmation !== "DELETE") return fail('Please type DELETE in capital letters to confirm.');
  // Never leave someone paying for an account that no longer exists.
  // A payment made moments ago must be known before the account goes, or it would keep renewing.
  await checkPayments(new Date(), profile.userId);
  const sub = await getSubscription(profile.userId);
  if (sub && (sub.status === "active" || sub.status === "past_due")) {
    try {
      await cancelPlan(profile.userId);
    } catch {
      return fail("We couldn't stop your subscription, so nothing has been deleted. Please try again in a few minutes, or contact support.");
    }
  }
  await deleteUserData(profile.userId);
  const { error } = await getSupabaseAdmin().auth.admin.deleteUser(profile.userId);
  if (error) return fail("We removed your data but couldn't close your login. Please contact support.");
  await audit("system", "account:deleted", null, {});
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  redirect("/?deleted=1");
}

export async function saveLetterAction(id: string | null, input: unknown): Promise<ActionResult> {
  return authedAction("saveLetter", async ({ profile }) => {
    const parsed = letterSchema.safeParse(input);
    if (!parsed.success) return fail("Please check the highlighted fields.", fieldErrorsOf(parsed.error.issues));
    if (id) await updateLetter(profile.userId, id, parsed.data);
    else id = await createLetter(profile.userId, profile.plan, parsed.data);
    await audit(`user:${profile.userId}`, "letter:save", `letter:${id}`);
    revalidatePath("/app", "layout");
    return ok(undefined, "Your letter is saved. Nobody can read it while you're well.");
  });
}

export async function deleteLetterAction(id: string): Promise<ActionResult> {
  return authedAction("deleteLetter", async ({ profile }) => {
    if (!(await deleteLetter(profile.userId, id))) return fail("That letter could not be found.");
    await audit(`user:${profile.userId}`, "letter:delete", `letter:${id}`);
    revalidatePath("/app", "layout");
    return ok(undefined, "Letter deleted.");
  });
}

export async function saveWishesAction(input: unknown): Promise<ActionResult> {
  return authedAction("saveWishes", async ({ profile }) => {
    const parsed = wishesSchema.safeParse(input);
    if (!parsed.success) return fail("Please check the highlighted fields.", fieldErrorsOf(parsed.error.issues));
    await saveWishes(profile.userId, parsed.data);
    await audit(`user:${profile.userId}`, "wishes:save", `user:${profile.userId}`);
    revalidatePath("/app", "layout");
    return ok(undefined, "Your wishes are saved.");
  });
}

export async function markAssetReviewedAction(id: string): Promise<ActionResult> {
  return authedAction("reviewAsset", async ({ profile }) => {
    if (!(await markAssetReviewed(profile.userId, id))) return fail("That asset could not be found.");
    revalidatePath("/app", "layout");
    return ok(undefined, "Thank you. Marked as still correct.");
  });
}

export async function inviteTrusteeAction(id: string): Promise<ActionResult> {
  return authedAction("inviteTrustee", async ({ profile }) => {
    const name = await inviteTrustee(profile, id);
    revalidatePath("/app", "layout");
    return ok(undefined, `We've asked ${name}. We'll email you when they answer.`);
  });
}

export async function pauseCheckinsAction(input: unknown): Promise<ActionResult> {
  return authedAction("pauseCheckins", async ({ profile }) => {
    const parsed = pauseSchema.safeParse(input);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Choose a date.", fieldErrorsOf(parsed.error.issues));
    const now = new Date();
    const until = new Date(`${parsed.data.until}T09:00:00+01:00`); // 9am in Lagos
    if (until <= now) return fail("Choose a date after today.", { until: "Choose a date after today" });
    if (until.getTime() - now.getTime() > (MAX_PAUSE_DAYS + 1) * DAY_MS) {
      return fail(`You can pause for up to ${MAX_PAUSE_DAYS} days.`, { until: `Choose a date within ${MAX_PAUSE_DAYS} days` });
    }
    const normal = new Date(now.getTime() + profile.checkinIntervalDays * DAY_MS);
    if (until <= normal) {
      await recordCheckin(profile.userId, "app", now);
      revalidatePath("/app", "layout");
      return ok(undefined, `No pause needed. We've checked you in, and we won't ask again until ${formatDate(normal)}.`);
    }
    await recordCheckin(profile.userId, "app", now);
    await setPause(profile.userId, until);
    await audit(`user:${profile.userId}`, "checkins:paused", `user:${profile.userId}`);
    revalidatePath("/app", "layout");
    return ok(undefined, `Safe travels. We'll ask again on ${formatDate(until)}.`);
  });
}

export async function resumeCheckinsAction(): Promise<ActionResult> {
  return authedAction("resumeCheckins", async ({ profile }) => {
    await recordCheckin(profile.userId, "app");
    const due = await setPause(profile.userId, null);
    await audit(`user:${profile.userId}`, "checkins:resumed", `user:${profile.userId}`);
    revalidatePath("/app", "layout");
    return ok(undefined, `Welcome back. Your next check-in is due ${formatDate(due)}.`);
  });
}

export async function upgradeAction(plan: "family" | "legacy", billing: "monthly" | "yearly"): Promise<ActionResult<{ url?: string }>> {
  return authedAction<{ url?: string }>("upgrade", async ({ profile }) => {
    if (plan !== "family" && plan !== "legacy") return fail("Unknown plan.");
    const every = billing === "yearly" ? "yearly" : "monthly";
    if (!getCapabilities().payments) {
      await joinWaitlist(profile.userId, profile.email, plan, every);
      return ok({}, "Payments are coming soon. We'll let you know the moment you can upgrade.");
    }
    if (!(await rateLimitAll([{ key: `checkout:${profile.userId}`, limit: 10, windowSeconds: 60 * 60 }]))) {
      return fail("You've tried a few times already. Please wait an hour and try again.");
    }
    return ok({ url: await startCheckout({ userId: profile.userId, email: profile.email }, plan, every) });
  });
}

export async function cancelPlanAction(): Promise<ActionResult> {
  return authedAction("cancelPlan", async ({ profile }) => {
    const until = await cancelPlan(profile.userId);
    revalidatePath("/app", "layout");
    return ok(undefined, `Cancelled. You keep your plan until ${formatDate(until)}, and you won't be charged again.`);
  });
}

export async function startTwoStepAction(): Promise<ActionResult<{ factorId: string; qr: string; secret: string }>> {
  return authedAction("startTwoStep", async ({ profile, user }) => {
    if (hasTwoStep(user)) return fail("Two-step sign-in is already on.");
    const supabase = await createSupabaseServerClient();
    // Clear any half-finished setup from an earlier try.
    for (const f of (user.factors ?? []).filter((f) => f.status !== "verified")) await supabase.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `${profile.email} ${Date.now()}`, issuer: "MyWillApp" });
    if (error || !data) return fail("We couldn't start the setup. Please try again.");
    return ok({ factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  });
}

export async function confirmTwoStepAction(factorId: string, code: string): Promise<ActionResult> {
  return authedAction("confirmTwoStep", async ({ profile }) => {
    const parsed = twoStepCodeSchema.safeParse(code);
    if (!parsed.success) return fail(parsed.error.issues[0]!.message);
    if (!(await rateLimitAll([{ key: `twostep:${profile.userId}`, ...LIMITS.twoStep }]))) return fail("Too many attempts. Please wait a few minutes and try again.");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: String(factorId), code: parsed.data });
    if (error) return fail("That code didn't match. Please check your app and try the newest code.");
    await audit(`user:${profile.userId}`, "auth:two_step_on", `user:${profile.userId}`, {}, await getClientIp());
    revalidatePath("/app/settings");
    return ok(undefined, "Two-step sign-in is on.");
  });
}

export async function turnOffTwoStepAction(code: string): Promise<ActionResult> {
  return authedAction("turnOffTwoStep", async ({ profile, user }) => {
    const parsed = twoStepCodeSchema.safeParse(code);
    if (!parsed.success) return fail(parsed.error.issues[0]!.message);
    if (!(await rateLimitAll([{ key: `twostep:${profile.userId}`, ...LIMITS.twoStep }]))) return fail("Too many attempts. Please wait a few minutes and try again.");
    const factors = (user.factors ?? []).filter((f) => f.status === "verified");
    if (!factors[0]) return fail("Two-step sign-in is already off.");
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factors[0].id, code: parsed.data });
    if (error) return fail("That code didn't match. Please try the newest code.");
    for (const f of factors) {
      const { error: e } = await supabase.auth.mfa.unenroll({ factorId: f.id });
      if (e) return fail("We couldn't turn it off. Please try again.");
    }
    await audit(`user:${profile.userId}`, "auth:two_step_off", `user:${profile.userId}`, {}, await getClientIp());
    revalidatePath("/app/settings");
    return ok(undefined, "Two-step sign-in is off.");
  });
}
