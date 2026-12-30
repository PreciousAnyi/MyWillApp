"use server";

import { redirect } from "next/navigation";
import { getEnv } from "@/env";
import { safeNext } from "@/lib/safe-redirect";
import { fail, ok, type ActionResult } from "@/lib/utils";
import { forgotSchema, loginSchema, resetSchema, signupSchema, twoStepCodeSchema } from "@/lib/validation";
import { audit } from "@/server/audit";
import { getClientIp, needsSecondStep } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/auth/supabase";
import { logger } from "@/server/logger";
import { LIMITS, rateLimitAll } from "@/server/ratelimit";

const TOO_MANY = "Too many attempts. Please wait a few minutes and try again.";

function fieldErrorsOf(issues: Array<{ path: PropertyKey[]; message: string }>) {
  const out: Record<string, string> = {};
  for (const i of issues) out[String(i.path[0])] ??= i.message;
  return out;
}

export async function signUpAction(input: unknown): Promise<ActionResult> {
  const parsed = signupSchema.safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", fieldErrorsOf(parsed.error.issues));
  const { email, password, fullName } = parsed.data;
  const ip = await getClientIp();
  if (!(await rateLimitAll([{ key: `signup:ip:${ip}`, ...LIMITS.signup }]))) return fail(TOO_MANY);

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${getEnv().APP_URL}/auth/confirm?next=/app/onboarding`,
      data: { full_name: fullName, disclaimer_accepted_at: new Date().toISOString() },
    },
  });
  if (error) {
    if (error.code === "weak_password") return fail("Please choose a stronger password.", { password: "Please choose a stronger password." });
    if (error.code === "over_email_send_rate_limit") return fail(TOO_MANY);
    // Anything else (including "already registered"): don't reveal whether the email exists.
    logger.warn({ code: error.code }, "signup error");
    // Our own fault, and true of any address: say so rather than sending them to an empty inbox.
    if (!error.status || error.status >= 500) return fail("We couldn't send your confirmation email just now. Please try again in a few minutes.");
  }
  await audit("anonymous", "auth:signup", null, {}, ip);
  return ok(undefined, "Check your email to confirm your account.");
}

export async function signInAction(input: unknown, next?: string): Promise<ActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", fieldErrorsOf(parsed.error.issues));
  const { email, password } = parsed.data;
  const ip = await getClientIp();
  const allowed = await rateLimitAll([
    { key: `login:ip:${ip}`, ...LIMITS.login },
    { key: `login:acct:${email}`, ...LIMITS.login },
  ]);
  if (!allowed) return fail(TOO_MANY);

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    if (error?.code === "email_not_confirmed") {
      return fail("Please confirm your email first. We've sent you a link.");
    }
    return fail("That email and password don't match. Please try again.");
  }
  await audit(`user:${data.user.id}`, "auth:login", `user:${data.user.id}`, { method: "password" }, ip);
  redirect(safeNext(next));
}

/** The second step: a code from the authenticator app. */
export async function secondStepAction(code: string, next?: string): Promise<ActionResult> {
  const parsed = twoStepCodeSchema.safeParse(code);
  if (!parsed.success) return fail(parsed.error.issues[0]!.message);
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  const ip = await getClientIp();
  if (!(await rateLimitAll([{ key: `twostep:${data.user.id}`, ...LIMITS.twoStep }]))) return fail(TOO_MANY);
  const factor = data.user.factors?.find((f) => f.status === "verified");
  if (!factor) redirect(safeNext(next));
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: parsed.data });
  if (error) {
    await audit(`user:${data.user.id}`, "auth:two_step_failed", `user:${data.user.id}`, {}, ip);
    return fail("That code didn't match. Please try the newest code from your app.");
  }
  redirect(safeNext(next));
}

export async function googleSignInAction(next?: string): Promise<ActionResult> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${getEnv().APP_URL}/auth/callback?next=${encodeURIComponent(safeNext(next))}` },
  });
  if (error || !data.url) return fail("Google sign-in isn't available right now. Please use email and password.");
  redirect(data.url);
}

export async function forgotPasswordAction(input: unknown): Promise<ActionResult> {
  const parsed = forgotSchema.safeParse(input);
  if (!parsed.success) return fail("Enter a valid email address.", fieldErrorsOf(parsed.error.issues));
  const ip = await getClientIp();
  const allowed = await rateLimitAll([
    { key: `forgot:ip:${ip}`, ...LIMITS.forgot },
    { key: `forgot:acct:${parsed.data.email}`, ...LIMITS.forgot },
  ]);
  if (!allowed) return fail(TOO_MANY);
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${getEnv().APP_URL}/auth/confirm?next=/reset-password`,
  });
  if (error) logger.warn({ code: error.code }, "reset request error");
  // Same answer whether or not the account exists.
  return ok(undefined, "If an account exists for that email, we've sent a reset link.");
}

export async function resetPasswordAction(input: unknown): Promise<ActionResult> {
  const parsed = resetSchema.safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", fieldErrorsOf(parsed.error.issues));
  const supabase = await createSupabaseServerClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return fail("Your reset link has expired. Please request a new one.");
  if (await needsSecondStep()) redirect("/two-step?next=/reset-password");
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return fail(error.code === "same_password" ? "Please choose a password you haven't used here before." : "We couldn't update your password. Please try again.");
  }
  await audit(`user:${userData.user.id}`, "auth:password_reset", `user:${userData.user.id}`, {}, await getClientIp());
  return ok(undefined, "Password updated.");
}

export async function resendVerificationAction(email: string): Promise<ActionResult> {
  const parsed = forgotSchema.safeParse({ email });
  if (!parsed.success) return fail("Enter a valid email address.");
  const ip = await getClientIp();
  if (!(await rateLimitAll([{ key: `resend:ip:${ip}`, ...LIMITS.forgot }, { key: `resend:acct:${parsed.data.email}`, ...LIMITS.forgot }]))) {
    return fail(TOO_MANY);
  }
  const supabase = await createSupabaseServerClient();
  await supabase.auth.resend({
    type: "signup",
    email: parsed.data.email,
    options: { emailRedirectTo: `${getEnv().APP_URL}/auth/confirm?next=/app/onboarding` },
  });
  return ok(undefined, "If that email is waiting for confirmation, we've sent a new link.");
}
