import "server-only";
import type { User } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { ensureProfile } from "../data/profiles";
import type { Profile } from "../db/schema";
import { createSupabaseServerClient } from "./supabase";

export interface SessionContext {
  user: User;
  profile: Profile;
}

/**
 * The authenticated user, verified with Supabase Auth on every request
 * (getUser() validates the JWT with the auth server, unlike getSession()).
 */
const getAuth = cache(async (): Promise<{ user: User; needsSecondStep: boolean } | null> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  if (!hasTwoStep(data.user)) return { user: data.user, needsSecondStep: false };
  // getUser() has just had this same token checked by the auth server, so its claims can be trusted.
  const { data: s } = await supabase.auth.getSession();
  return { user: data.user, needsSecondStep: assuranceLevel(s.session?.access_token) !== "aal2" };
});

export function hasTwoStep(user: User): boolean {
  return (user.factors ?? []).some((f) => f.status === "verified");
}

export function assuranceLevel(jwt: string | undefined): string | null {
  try {
    const claims = JSON.parse(Buffer.from(jwt!.split(".")[1]!, "base64url").toString("utf8")) as { aal?: string };
    return claims.aal ?? null;
  } catch {
    return null;
  }
}

/** Signed in with a password (or Google) but still owing the code from their phone. */
export async function needsSecondStep(): Promise<boolean> {
  return (await getAuth())?.needsSecondStep ?? false;
}

/** Null for anyone not fully signed in, including people who haven't entered their second-step code. */
export const getSession = cache(async (): Promise<SessionContext | null> => {
  const data = await getAuth();
  if (!data || data.needsSecondStep) return null;
  const profile = await ensureProfile({
    userId: data.user.id,
    email: data.user.email ?? "",
    fullName: (data.user.user_metadata?.full_name as string | undefined) ?? (data.user.user_metadata?.name as string | undefined) ?? "",
    disclaimerAcceptedAt: (data.user.user_metadata?.disclaimer_accepted_at as string | undefined) ?? null,
  });
  return { user: data.user, profile };
});

export async function requireUser(): Promise<SessionContext> {
  const session = await getSession();
  if (!session) redirect((await needsSecondStep()) ? "/two-step" : "/login");
  return session;
}

export async function requireOnboardedUser(): Promise<SessionContext> {
  const session = await requireUser();
  if (!session.profile.disclaimerAcceptedAt) redirect("/app/onboarding");
  return session;
}

export async function requireAdmin(): Promise<SessionContext> {
  const session = await getSession();
  if (!session) redirect((await needsSecondStep()) ? "/two-step?next=/admin" : "/login");
  // 404 rather than 403 so the admin area isn't advertised.
  if (session.profile.role !== "admin") notFound();
  return session;
}

export async function getClientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

export async function getUserAgent(): Promise<string> {
  return (await headers()).get("user-agent")?.slice(0, 200) ?? "";
}
