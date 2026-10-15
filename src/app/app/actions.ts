"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fail, ok, type ActionResult } from "@/lib/utils";
import { normalizePhone } from "@/lib/phone";
import {
  assetSchema,
  changePasswordSchema,
  checkinSettingsSchema,
  profileSchema,
  securityQuestionsSchema,
  trusteeSchema,
} from "@/lib/validation";
import { authedAction, fieldErrorsOf, fileFromForm } from "@/server/actions";
import { audit } from "@/server/audit";
import { requireUser, getClientIp } from "@/server/auth/session";
import { createSupabaseServerClient, getSupabaseAdmin } from "@/server/auth/supabase";
import { assertCanUploadDocuments } from "@/server/billing/limits";
import { deleteUserData, joinWaitlist } from "@/server/data/account";
import { createAsset, deleteAsset, updateAsset, type AssetSharing } from "@/server/data/assets";
import { recordCheckin } from "@/server/data/checkins";
import { deleteOwnedFile, storeFile } from "@/server/data/files";
import { acceptDisclaimer, updateCheckinSettings, updateProfile } from "@/server/data/profiles";
import { setQuestions } from "@/server/data/securityQuestions";
import { createTrustee, deleteTrustee, updateTrustee } from "@/server/data/trustees";
import { UserFacingError } from "@/server/errors";
import { LIMITS, rateLimitAll } from "@/server/ratelimit";
import { formatDate } from "@/lib/format";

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
  await deleteUserData(profile.userId);
  const { error } = await getSupabaseAdmin().auth.admin.deleteUser(profile.userId);
  if (error) return fail("We removed your data but couldn't close your login. Please contact support.");
  await audit("system", "account:deleted", null, {});
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  redirect("/?deleted=1");
}

export async function joinWaitlistAction(plan: "family" | "legacy", billing: "monthly" | "yearly"): Promise<ActionResult> {
  return authedAction("joinWaitlist", async ({ profile }) => {
    if (plan !== "family" && plan !== "legacy") return fail("Unknown plan.");
    await joinWaitlist(profile.userId, profile.email, plan, billing === "yearly" ? "yearly" : "monthly");
    return ok(undefined, "Payments coming soon.");
  });
}
